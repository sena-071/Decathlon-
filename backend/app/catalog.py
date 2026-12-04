"""Données produits lues côté serveur (les mêmes fichiers que le site).

Pour réécrire une fiche, l'IA ne reçoit que ce que le serveur a lu lui-même :
le navigateur ne peut donc pas lui faire dire autre chose que la fiche.
"""
from __future__ import annotations

import hashlib
import json
import re
from dataclasses import dataclass
from pathlib import Path

CATFR = {'Sac': 'Sac à dos et bagagerie', 'Veste': 'Vestes et polaires', 'Vêtement': 'Vêtements', 'Accessoire': 'Accessoires',
         'Camping': 'Camping', 'Chaussures': 'Chaussures', 'Randonnée': 'Bâtons et raquettes', 'Vélo': 'Vélos',
         'Chaussettes': 'Chaussettes', 'Cyclisme': 'Textile cyclisme'}
CXFR = {'simple': 'simple', 'intermediate': 'intermédiaire', 'complex': 'technique'}


@dataclass(frozen=True)
class Product:
    key: str
    name: str
    official: bool
    rating: float | None
    rating_count: int | None
    source: str          # texte de référence transmis à l'IA (et seule base de vérification)
    digest: str          # change si les données changent : invalide le cache
    usages: tuple = ()   # usages proposés (sports listés dans la fiche) : (identifiant, libellé)
    universe: str = 'sport'
    tech: int = 1        # technicité : 0 simple, 1 intermédiaire, 2 technique
    thumb: str = ''
    short: str = ''
    price: str = ''


def _js_object(path: Path) -> dict:
    s = path.read_text(encoding='utf-8')
    return json.loads(s[s.index('{'):s.rindex('}') + 1])


def _fr_names(path: Path) -> dict[int, list[str]]:
    out = {}
    if not path.exists():
        return out
    for m in re.finditer(r"^\s*(\d+)\s*:\s*\[(.*)\]", path.read_text(encoding='utf-8'), re.M):
        out[int(m.group(1))] = [x.replace("\\'", "'") for x in re.findall(r"'((?:\\'|[^'])*)'", m.group(2))]
    return out


def slug(t: str) -> str:
    import unicodedata
    t = unicodedata.normalize('NFKD', t).encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]+', '-', t).strip('-')


def _clean(t) -> str:
    return re.sub(r'[ \t]+', ' ', str(t or '')).strip()


def _official_source(p: dict) -> str:
    L = [f"PRODUIT : {_clean(p['name'])}", f"Marque : {_clean(p.get('brand'))}", f"Nature : {_clean(p.get('nature'))}"]
    for k, lab in (('catchline', 'Accroche'), ('designedFor', 'Conçu pour')):
        if p.get(k):
            L.append(f'{lab} : {_clean(p[k])}')
    if p.get('benefits'):
        L.append('BÉNÉFICES :')
        L += [f"- {_clean(b['label'])} : {_clean(b['value'])}" for b in p['benefits']]
    if p.get('specs'):
        L.append('CARACTÉRISTIQUES :')
        L += [f'- {_clean(k)} : {_clean(v)}' for k, v in p['specs'].items()]
    if p.get('weight'):
        L.append(f"- poids communiqué : {_clean(p['weight'])}")
    comp = (p.get('models') or [{}])[0].get('composition')
    if comp:
        L.append(f'- composition : {_clean(comp)}')
    if p.get('features'):
        L.append('DESCRIPTION DÉTAILLÉE :')
        L += [f"- {_clean(f.get('title'))} : {_clean(f.get('text'))}" for f in p['features']]
    sizes, colors, prices = [], [], set()
    for m in p.get('models') or []:
        colors.append(_clean(m.get('color')))
        for s in m.get('skus') or []:
            if s['size'] not in sizes:
                sizes.append(s['size'])
            prices.add(s['price'])
    if sizes:
        L.append('Tailles : ' + ', '.join(sizes))
    if colors:
        L.append('Coloris : ' + ', '.join(dict.fromkeys(colors)))
    if prices:
        L.append('Prix (€) : ' + ', '.join(f'{x:g}'.replace('.', ',') for x in sorted(prices)))
    g = p.get('guarantee') or []
    if len(g) > 1:
        L.append(f'Garantie : {_clean(g[1])}')
    elif g:
        L.append(f'Garantie : {g[0]} an(s)')
    for k, lab in (('restriction', 'Limite d\'utilisation'), ('maintenance', 'Entretien'), ('storage', 'Stockage'), ('labTests', 'Tests')):
        if p.get(k):
            L.append(f'{lab} : {_clean(p[k])}')
    if p.get('care'):
        L.append('Étiquette d\'entretien : ' + ' '.join(_clean(c) for c in p['care']))
    if p.get('sports'):
        L.append('Sports : ' + ', '.join(p['sports']))
    r = p.get('reviews') or {}
    if r.get('count'):
        L.append(f"Avis : note moyenne {str(r['notation']).replace('.', ',')} sur 5, {r['count']} avis")
    return '\n'.join(L)


def _catalogue_source(c: dict, fr: list[str] | None) -> str:
    name = fr[0] if fr else c['name']
    brand = c['name'].split()[0] if c['name'][:1].isupper() else ''
    L = [f'PRODUIT : {name}', f"Désignation d'origine : {c['name']}"]
    if brand:
        L.append(f'Marque : {brand}')
    L += [f"Famille : {CATFR.get(c['category'], c['category'])}",
          f"Niveau de technicité (classement du catalogue) : {CXFR.get(c.get('complexity'), c.get('complexity'))}",
          f"Prix catalogue : {c['price']:g} dollars US".replace('.', ','),
          "Le catalogue ne fournit ni description, ni matière, ni dimensions, ni caractéristiques techniques, ni avis."]
    return '\n'.join(L)


class Catalog:
    def __init__(self, site_dir: Path):
        data = _js_object(site_dir / 'data' / 'products.js')
        fr = _fr_names(site_dir / 'data' / 'catalogue-fr.js')
        self.products: dict[str, Product] = {}
        meta = {'gravel': ('velo', 2, 'GRVL AF'), 'socks': ('raquette', 0, 'RS 100')}
        for key, p in data['official'].items():
            u, tech, short = meta.get(key, ('sport', 1, ''))
            m0 = (p.get('models') or [{}])[0]
            price = min((k['price'] for m in p.get('models') or [] for k in m.get('skus') or []), default=None)
            self._add(key, _clean(p['name']), True, p.get('reviews') or {}, _official_source(p),
                      tuple((slug(x), x[:1].upper() + x[1:]) for x in dict.fromkeys(p.get('sports') or [])),
                      u, tech, (m0.get('images') or [''])[0], short or _clean(p['name']), f'{price:g} €'.replace('.', ',') if price else '')
        for c in data['catalogue']:
            names = fr.get(c['id'])
            self._add(f"p-{c['id']}", names[0] if names else c['name'], False, {}, _catalogue_source(c, names), (),
                      names[2] if names and len(names) > 2 else 'sport', {'simple': 0, 'intermediate': 1, 'complex': 2}.get(c.get('complexity'), 1),
                      c.get('thumb', ''), names[1] if names and len(names) > 1 else c['name'], f"{c['price']:g} $".replace('.', ','))

    def _add(self, key, name, official, reviews, source, usages=(), universe='sport', tech=1, thumb='', short='', price=''):
        self.products[key] = Product(key, name, official, reviews.get('notation'), reviews.get('count'), source,
                                     hashlib.sha256(source.encode()).hexdigest()[:12], usages, universe, tech, thumb, short, price)

    def get(self, key: str) -> Product | None:
        return self.products.get(key)
