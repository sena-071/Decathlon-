"""Outils d'exploitation.

  python -m backend.app.tools warm [produit ...]        pré-génère les fiches adaptées (tous les usages)
                                                       et les enregistre dans backend/data/lecture-cache.json
  python -m backend.app.tools import-reviews FICHIER PRODUIT
                                                       importe des avis réels (CSV ou JSON) pour un produit

Sans argument, `warm` traite les deux produits officiels du défi.
Le fichier pré-généré est copié dans l'image : la démonstration ne dépend pas du quota Groq.
"""
from __future__ import annotations

import asyncio
import dataclasses
import json
import sys
from pathlib import Path

import httpx

from .catalog import Catalog
from .config import load_settings
from .groq import UpstreamError
from .lecture import Lecture, import_reviews, load_reviews


async def warm(keys: list[str]) -> None:
    # la démonstration mérite le meilleur modèle : on attend son quota plutôt que de basculer
    s = dataclasses.replace(load_settings(), models=load_settings().models[:1])
    cat = Catalog(s.site_dir)
    lec = Lecture(s, cat)
    out_file = s.data_dir / 'lecture-cache.json'
    baked = dict(lec.baked)
    async with httpx.AsyncClient(timeout=httpx.Timeout(60, connect=20)) as client:
        for key in keys or ['gravel', 'socks']:
            p = cat.get(key)
            if not p:
                print(f'{key} : produit inconnu'); continue
            valid = set()
            for usage in [''] + [u for u, _ in p.usages]:
                ck = lec.cache_key(p, usage, load_reviews(s.data_dir, key))
                valid.add(ck)
                if ck in baked:
                    print(f'{key} / {usage or "-"} : déjà prêt'); continue
                for attempt in range(12):
                    try:
                        v = await lec.get(client, p, usage)
                        break
                    except UpstreamError as e:
                        pause = e.retry_after or 20
                        print(f'{key} / {usage or "-"} : {e.message} (pause {pause} s)', flush=True)
                        await asyncio.sleep(pause)
                else:
                    print(f'{key} / {usage or "-"} : abandon'); continue
                baked[ck] = lec.mem[ck]
                print(f"{key} / {usage or '-'} : ok ({v.get('model')}, {len(v['benefices'])} bénéfices, {sum(len(g['lignes']) for g in v['fiche'])} lignes)", flush=True)
                out_file.parent.mkdir(parents=True, exist_ok=True)
                out_file.write_text(json.dumps(baked, ensure_ascii=False, indent=1), encoding='utf-8')
            # anciennes versions du même produit (données modifiées) : retirées
            for ck in [c for c in baked if c.startswith(key + '|') and c not in valid]:
                del baked[ck]
    out_file.write_text(json.dumps(baked, ensure_ascii=False, indent=1), encoding='utf-8')
    print(f'{len(baked)} fiches dans {out_file}')


def main(argv: list[str]) -> None:
    if not argv or argv[0] in ('-h', '--help'):
        print(__doc__); return
    if argv[0] == 'warm':
        asyncio.run(warm(argv[1:]))
    elif argv[0] == 'import-reviews' and len(argv) == 3:
        s = load_settings()
        if not Catalog(s.site_dir).get(argv[2]):
            sys.exit(f'Produit inconnu : {argv[2]}')
        n = import_reviews(Path(argv[1]), s.data_dir, argv[2])
        print(f'{n} avis importés pour {argv[2]}. Lancez ensuite : python -m backend.app.tools warm {argv[2]}')
    else:
        print(__doc__); sys.exit(2)


if __name__ == '__main__':
    main(sys.argv[1:])
