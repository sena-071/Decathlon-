"""Tests du backend. Groq est simulé (httpx.MockTransport) : aucun appel réseau, aucun quota consommé.
Lancement : .venv/bin/python -m pytest backend/tests -q
"""
from __future__ import annotations

import dataclasses
import json
import tempfile
from pathlib import Path

import httpx
import pytest
from fastapi.testclient import TestClient

from backend.app.config import load_settings
from backend.app.main import create_app

ORIGIN = 'https://cameleon.exemple.fr'


def sse(*texts: str, usage: bool = True) -> bytes:
    out = []
    for t in texts:
        out.append('data: ' + json.dumps({'choices': [{'delta': {'content': t}}]}))
        out.append('data: ' + json.dumps({'choices': [{'delta': {'reasoning': 'pensée interne'}}]}))
    if usage:
        out.append('data: ' + json.dumps({'choices': [{'delta': {}}], 'x_groq': {'usage': {'prompt_tokens': 10, 'completion_tokens': 5}}}))
    out.append('data: [DONE]')
    return ('\n\n'.join(out) + '\n\n').encode()


class FakeGroq:
    """Répond selon un scénario par modèle et garde les requêtes reçues."""

    def __init__(self, plan: dict):
        self.plan, self.calls = plan, []

    def __call__(self, request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content)
        self.calls.append(body)
        status, content, headers = self.plan.get(body['model'], (200, sse('Bonjour'), {}))
        if isinstance(content, Exception):
            raise content
        return httpx.Response(status, content=content, headers={'content-type': 'text/event-stream', **headers})


def settings(**over):
    d = Path(tempfile.mkdtemp())
    s = dataclasses.replace(load_settings(), groq_api_key='test-key', env='production', allowed_origins=[ORIGIN], data_dir=d)
    return dataclasses.replace(s, **over)


def client_for(s, fake):
    return TestClient(create_app(s, transport=httpx.MockTransport(fake)), base_url='https://testserver')


def make(plan=None, **over):
    fake = FakeGroq(plan or {})
    return client_for(settings(models=['m1', 'm2'], **over), fake), fake


def ask(client, q='Quelle taille ?', level='expert', **kw):
    body = kw.pop('body', None) or {'level': level, 'context': 'PAGE AFFICHÉE\nAccueil', 'messages': [{'role': 'user', 'content': q}]}
    headers = {'Origin': ORIGIN, 'Content-Type': 'application/json', **kw.pop('headers', {})}
    return client.post('/api/chat', content=json.dumps(body), headers=headers)


def text_of(r) -> str:
    out = ''
    for ev in r.text.split('\n\n'):
        if ev.startswith('data: ') and ev[6:] != '[DONE]':
            out += json.loads(ev[6:]).get('t', '')
    return out


# ---------------------------------------------------------------- site statique
def test_site_et_en_tetes():
    c, _ = make()
    with c:
        r = c.get('/')
        assert r.status_code == 200 and 'Caméléon' in r.text
        h = r.headers
        assert "script-src 'self'" in h['content-security-policy']
        assert 'upgrade-insecure-requests' in h['content-security-policy']
        assert h['x-content-type-options'] == 'nosniff' and h['x-frame-options'] == 'DENY'
        assert h['cache-control'] == 'no-cache'
        assert c.get('/js/app.js', headers={'Accept-Encoding': 'gzip'}).headers.get('content-encoding') == 'gzip'
        assert 'max-age=604800' in c.get('/img/official/8766974-0-800.webp').headers['cache-control']
        etag = c.get('/css/app.css').headers['etag']
        assert c.get('/css/app.css', headers={'If-None-Match': etag}).status_code == 304


@pytest.mark.parametrize('path', ['/../.env', '/%2e%2e/.env', '/..%2f.env', '/backend/app/config.py', '/server.py', '/.env'])
def test_fichiers_hors_site_inaccessibles(path):
    c, _ = make()
    with c:
        r = c.get(path)
        assert r.status_code == 404 and 'GROQ' not in r.text


def test_sondes():
    c, _ = make()
    with c:
        assert c.get('/api/health').json() == {'status': 'ok'}
        assert c.get('/api/ready').json()['status'] == 'ready'
        assert c.get('/api/inconnu').status_code == 404
        assert c.get('/api/docs').status_code == 404          # documentation fermée en production


# ---------------------------------------------------------------- conseiller
def test_reponse_en_flux_sans_raisonnement():
    c, fake = make({'m1': (200, sse('Taille ', 'M.'), {})})
    with c:
        r = ask(c)
        assert r.status_code == 200 and r.headers['content-type'].startswith('text/event-stream')
        assert text_of(r) == 'Taille M.'
        assert 'pensée interne' not in r.text
        assert r.headers.get('content-encoding') is None       # pas de compression sur un flux SSE
        sent = fake.calls[0]
        assert sent['messages'][0]['role'] == 'system' and 'NIVEAU : EXPERT' in sent['messages'][0]['content']
        assert 'DONNÉES DU SITE' in sent['messages'][0]['content']


def test_niveau_inconnu_refuse():
    c, _ = make()
    with c:
        assert ask(c, level='hacker').status_code == 400


def test_bascule_de_modele_sur_quota():
    c, fake = make({'m1': (429, b'{}', {'retry-after': '7'}), 'm2': (200, sse('Secours'), {})})
    with c:
        r = ask(c)
        assert r.status_code == 200 and text_of(r) == 'Secours'
        assert [x['model'] for x in fake.calls] == ['m1', 'm2']


def test_tous_les_quotas_epuises():
    c, _ = make({'m1': (429, b'{}', {'retry-after': '7'}), 'm2': (429, b'{}', {'retry-after': '3'})})
    with c:
        r = ask(c)
        assert r.status_code == 429 and r.headers['retry-after'] == '4' and '4 s' in r.json()['error']   # +1 s de marge


def test_cle_invalide_sans_fuite():
    c, fake = make({'m1': (401, b'{"error":{"message":"Invalid API Key gsk_xxx"}}', {})})
    with c:
        r = ask(c)
        assert r.status_code == 503 and 'gsk' not in r.text and 'Invalid' not in r.text
        assert len(fake.calls) == 1                            # pas d'essai inutile sur les autres modèles


def test_panne_reseau_puis_secours():
    c, _ = make({'m1': (0, httpx.ConnectError('boom'), {}), 'm2': (200, sse('ok'), {})})
    with c:
        assert text_of(ask(c)) == 'ok'


def test_toutes_pannes():
    c, _ = make({'m1': (500, b'', {}), 'm2': (503, b'', {})})
    with c:
        r = ask(c)
        assert r.status_code == 502 and 'indisponible' in r.json()['error']


def test_erreur_en_cours_de_flux():
    bad = sse('Début') .replace(b'data: [DONE]', b'data: {"error": {"message": "overloaded"}}')
    c, _ = make({'m1': (200, bad, {})})
    with c:
        r = ask(c)
        assert 'Début' in text_of(r) and 'interrompue' in r.text and 'overloaded' not in r.text


# ---------------------------------------------------------------- protections
def test_origine_etrangere_refusee():
    c, fake = make()
    with c:
        assert ask(c, headers={'Origin': 'https://pirate.example'}).status_code == 403
        r = c.post('/api/chat', content='{}', headers={'Content-Type': 'application/json'})   # sans Origin ni Referer
        assert r.status_code == 403 and not fake.calls


def test_format_et_taille():
    c, fake = make()
    with c:
        assert ask(c, headers={'Content-Type': 'text/plain'}).status_code == 415
        assert ask(c, q='x' * 5000).status_code == 400
        big = {'level': 'expert', 'context': 'x' * 70_000, 'messages': [{'role': 'user', 'content': 'q'}]}
        assert ask(c, body=big).status_code == 413
        last_assistant = {'level': 'expert', 'context': '', 'messages': [{'role': 'assistant', 'content': 'q'}]}
        assert ask(c, body=last_assistant).status_code == 400
        assert c.post('/api/chat', content='pas du json', headers={'Origin': ORIGIN, 'Content-Type': 'application/json'}).status_code == 400
        assert not fake.calls


def test_limite_de_debit():
    c, fake = make(rate_per_min=2, rate_burst=2)
    with c:
        assert ask(c).status_code == 200 and ask(c).status_code == 200
        r = ask(c)
        assert r.status_code == 429 and int(r.headers['retry-after']) > 0
        assert len(fake.calls) == 2


def test_historique_tronque_cote_serveur():
    c, fake = make(max_turns=2)
    with c:
        msgs = [{'role': 'user' if i % 2 == 0 else 'assistant', 'content': f'm{i}'} for i in range(4)] + [{'role': 'user', 'content': 'fin'}]
        assert ask(c, body={'level': 'debutant', 'context': '', 'messages': msgs}).status_code == 200
        sent = fake.calls[0]['messages']
        assert [m['content'] for m in sent[1:]] == ['m3', 'fin']


def test_production_exige_la_configuration(monkeypatch):
    monkeypatch.setenv('APP_ENV', 'production')
    monkeypatch.setenv('GROQ_API_KEY', '')
    monkeypatch.setenv('ALLOWED_ORIGINS', ORIGIN)
    with pytest.raises(SystemExit):
        load_settings()
    monkeypatch.setenv('GROQ_API_KEY', 'k')
    monkeypatch.setenv('ALLOWED_ORIGINS', '')
    with pytest.raises(SystemExit):
        load_settings()


# ---------------------------------------------------------------- fiche adaptée (niveau 4 du défi)
def view_json(extra_line_value='12 vitesses', avis=None):
    v = {
        'essentiel': {'debutant': 'Un vélo pour rouler sur route et chemins.', 'expert': 'Gravel aluminium, transmission 1x12.'},
        'limites': [{'texte': 'Ne pas dépasser 110 kg', 'usage': True}, {'texte': 'Supporte 150 kg', 'usage': False}],
        'benefices': [{'titre': 'Des vitesses pour grimper', 'caracteristique': '12 vitesses', 'effet': 'Les montées restent faisables.'},
                      {'titre': 'Inventé', 'caracteristique': '24 vitesses', 'effet': 'Chiffre absent des données.'}],
        'termes': [{'terme': 'Tubeless', 'explication': 'Pneu monté sans chambre à air.'}],
        'fiche': [{'groupe': 'Transmission', 'lignes': [{'element': 'Vitesses', 'valeur': extra_line_value, 'condition': '', 'compatibilite': '', 'implication': ''},
                                                        {'element': 'Poids', 'valeur': '7,2 kg', 'condition': '', 'compatibilite': '', 'implication': ''}]}],
        'manquants': ['Rayon de braquage'],
    }
    if avis:
        v['avis'] = avis
    return v


class FakeJsonGroq(FakeGroq):
    def __init__(self, obj):
        super().__init__({})
        self.obj = obj

    def __call__(self, request):
        body = json.loads(request.content)
        self.calls.append(body)
        assert body['stream'] is False and body['response_format'] == {'type': 'json_object'}
        return httpx.Response(200, json={'choices': [{'message': {'content': json.dumps(self.obj, ensure_ascii=False)}}], 'usage': {}})


def make_lecture(tmp_path, obj, **over):
    fake = FakeJsonGroq(obj)
    return client_for(settings(models=['m1'], data_dir=tmp_path, **over), fake), fake


SAME = {'Sec-Fetch-Site': 'same-origin', 'Referer': ORIGIN + '/'}


def test_lecture_deux_vues_et_fidelite(tmp_path):
    c, fake = make_lecture(tmp_path, view_json())
    with c:
        r = c.get('/api/lecture/gravel?usage=gravel', headers=SAME)
        assert r.status_code == 200
        j = r.json()
        assert j['essentiel']['debutant'] and j['essentiel']['expert']          # les deux niveaux en un seul appel
        assert [b['titre'] for b in j['benefices']] == ['Des vitesses pour grimper']   # « 24 vitesses » retiré
        assert [l['texte'] for l in j['limites']] == ['Ne pas dépasser 110 kg']         # « 150 kg » retiré
        assert [l['element'] for l in j['fiche'][0]['lignes']] == ['Vitesses']          # « 7,2 kg » retiré
        assert j['usage'] == 'gravel' and {'id': 'gravel', 'label': 'Gravel'} in j['usages']
        assert j['note'] == 4.46 and j['nombre_avis'] == 137 and j['avis_textes'] == 0
        prompt = fake.calls[0]['messages'][1]['content']
        assert 'USAGE RECHERCHÉ : Gravel' in prompt and 'SRAM' in prompt
        # deuxième visite : servie par le cache, sans appel ni contrôle d'origine
        assert c.get('/api/lecture/gravel?usage=gravel').json()['cached'] is True
        assert len(fake.calls) == 1


def test_lecture_refus(tmp_path):
    c, fake = make_lecture(tmp_path, view_json())
    with c:
        assert c.get('/api/lecture/inconnu', headers=SAME).status_code == 404
        assert c.get('/api/lecture/gravel?usage=ski', headers=SAME).status_code == 400
        assert c.get('/api/lecture/gravel', headers={'Sec-Fetch-Site': 'cross-site', 'Origin': 'https://pirate.example'}).status_code == 403
        assert c.get('/api/lecture/gravel').status_code == 403          # génération sans Origin ni Referer en production
        assert not fake.calls


def test_lecture_produit_catalogue_sans_donnees(tmp_path):
    c, fake = make_lecture(tmp_path, view_json(extra_line_value='non renseigné'))
    with c:
        j = c.get('/api/lecture/p-51', headers=SAME).json()
        assert j['usages'] == [] and j['note'] is None
        assert j['fiche'][0]['lignes'][0]['valeur'] == 'non renseigné'
        assert 'ne fournit ni description' in fake.calls[0]['messages'][1]['content']


def test_avis_classes_par_pertinence_pas_par_note(tmp_path):
    (tmp_path / 'reviews').mkdir()
    (tmp_path / 'reviews' / 'gravel.json').write_text(json.dumps([
        {'id': 'A1', 'texte': 'Super vélo !', 'note': 5, 'date': '2026-10-01'},
        {'id': 'A2', 'texte': 'Après 800 km de chemins, les pneus de 45 mm accrochent bien, freinage stable.', 'note': 3, 'date': '2026-09-01'},
        {'id': 'A3', 'texte': 'Pédalier 40 dents un peu juste dans les côtes à 12 %.', 'note': 4, 'date': '2026-08-01'},
    ]), encoding='utf-8')
    avis = {'evaluations': [
        # le modèle surnote l'avis vide : le serveur l'écarte quand même (moins de 6 mots)
        {'id': 'A1', 'utile_debutant': 3, 'utile_expert': 3, 'precision': 3, 'usage': 3, 'pourquoi_debutant': 'Avis enthousiaste.'},
        {'id': 'A2', 'utile_debutant': 3, 'utile_expert': 2, 'precision': 3, 'usage': 3, 'pourquoi_debutant': 'Décrit 800 km sur chemins.', 'pourquoi_expert': 'Retour sur 800 km.'},
        {'id': 'A3', 'utile_debutant': 0, 'utile_expert': 3, 'precision': 3, 'usage': 2, 'pourquoi_expert': 'Rapport de développement chiffré.'},
        {'id': 'FAUX', 'utile_debutant': 3, 'utile_expert': 3, 'precision': 3}],
        'forts': [{'texte': 'Des clients louent l\'adhérence des pneus.', 'ids': ['A2', 'FAUX']}],
        'limites': [{'texte': 'Un client trouve le plateau juste en montée.', 'ids': ['A3']}],
        'desaccords': [{'texte': 'Inventé', 'ids': ['ZZZ']}]}
    c, fake = make_lecture(tmp_path, view_json(avis=avis))
    with c:
        j = c.get('/api/lecture/gravel', headers=SAME).json()
        assert j['avis_textes'] == 3
        cl = j['avis']['classement']
        assert [r['id'] for r in cl['expert']] == ['A3', 'A2']                 # A1 (5 étoiles, « Super vélo ! ») écarté
        assert [r['id'] for r in cl['debutant']] == ['A2']                     # A3 n'apprend rien à un débutant
        assert cl['expert'][0]['pourquoi'] == 'Rapport de développement chiffré.'
        assert j['avis']['forts'][0]['ids'] == ['A2']                          # identifiant inconnu retiré
        assert j['avis']['desaccords'] == []                                   # synthèse sans avis réel retirée
        assert '[A2]' in fake.calls[0]['messages'][1]['content']
        assert j['avis_fictifs'] is False and cl['expert'][0]['fictif'] is False   # avis réels : pas de mention « fictif »


def test_avis_fictifs_signales(tmp_path):
    (tmp_path / 'reviews').mkdir()
    (tmp_path / 'reviews' / 'gravel.json').write_text(json.dumps([
        {'id': 'G1', 'texte': 'Freins puissants et rassurants dans les descentes de chemin.', 'note': 4, 'fictif': True},
        {'id': 'G2', 'texte': 'Pneus larges, ils accrochent bien sur les graviers.', 'note': 5, 'fictif': 'oui'}]), encoding='utf-8')   # seul true compte
    avis = {'evaluations': [{'id': 'G1', 'utile_debutant': 3, 'precision': 2}, {'id': 'G2', 'utile_debutant': 1, 'precision': 1}]}
    c, _ = make_lecture(tmp_path, view_json(avis=avis))
    with c:
        j = c.get('/api/lecture/gravel', headers=SAME).json()
        assert j['avis_fictifs'] is True
        assert {r['id']: r['fictif'] for r in j['avis']['classement']['debutant']} == {'G1': True, 'G2': False}


# ---------------------------------------------------------------- sans compte
def test_ia_ouverte_sans_compte_ni_cookie(tmp_path):
    c, fake = make_lecture(tmp_path, view_json())
    with c:
        r = c.get('/api/lecture/gravel', headers=SAME)
        assert r.status_code == 200 and 'set-cookie' not in r.headers
        for path in ('/api/me', '/api/auth/providers', '/api/auth/google/start', '/api/me/recommandations'):
            assert c.get(path).status_code == 404
    c, fake = make()
    with c:
        r = ask(c)
        assert r.status_code == 200 and 'set-cookie' not in r.headers and len(fake.calls) == 1
