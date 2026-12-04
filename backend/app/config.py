"""Configuration : uniquement par variables d'environnement (12-factor).

En développement, un fichier .env à la racine du projet est lu s'il existe ;
en production, les variables viennent de l'hôte (Docker, systemd…), et le
fichier .env n'est jamais copié dans l'image.
"""
from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]   # motion-lab-source/


def _load_dotenv(path: Path) -> None:
    """Lit un .env simple (CLÉ=valeur) sans écraser l'environnement existant."""
    if not path.is_file():
        return
    for line in path.read_text(encoding='utf-8').splitlines():
        line = line.strip()
        if not line or line.startswith('#') or '=' not in line:
            continue
        k, v = line.split('=', 1)
        os.environ.setdefault(k.strip(), v.strip().strip('"\''))


def _list(name: str, default: str) -> list[str]:
    return [x.strip() for x in os.environ.get(name, default).split(',') if x.strip()]


def _int(name: str, default: int) -> int:
    try:
        return int(os.environ.get(name, default))
    except ValueError as e:
        raise SystemExit(f'Variable {name} invalide : un entier est attendu.') from e


@dataclass(frozen=True)
class Settings:
    groq_api_key: str
    groq_url: str
    models: list[str]
    site_dir: Path
    env: str                      # 'production' ou 'development'
    allowed_origins: list[str]    # origines autorisées à appeler /api/chat depuis un navigateur
    rate_per_min: int             # questions par minute et par adresse
    rate_burst: int               # rafale tolérée
    max_concurrent: int           # appels simultanés vers Groq, tous clients confondus
    max_concurrent_per_ip: int
    upstream_timeout: float       # secondes : connexion et attente du premier octet
    stream_idle_timeout: float    # secondes sans recevoir de texte avant d'abandonner
    max_body: int                 # octets
    max_context: int              # caractères
    max_message: int              # caractères par message
    max_turns: int                # messages d'historique transmis
    max_tokens: int               # tokens de réponse
    log_level: str
    data_dir: Path = ROOT / 'backend' / 'data'   # avis importés et fiches adaptées pré-générées
    extra: dict = field(default_factory=dict)

    @property
    def is_prod(self) -> bool:
        return self.env == 'production'


def load_settings() -> Settings:
    _load_dotenv(ROOT / '.env')
    on_vercel = bool(os.environ.get('VERCEL'))
    env = os.environ.get('APP_ENV', 'production' if on_vercel else 'development').lower()
    # Vercel : les adresses du déploiement (production, branche, aperçu) sont autorisées d'office
    vercel_origins = ','.join('https://' + os.environ[k] for k in ('VERCEL_PROJECT_PRODUCTION_URL', 'VERCEL_BRANCH_URL', 'VERCEL_URL') if os.environ.get(k))
    s = Settings(
        groq_api_key=os.environ.get('GROQ_API_KEY', '').strip(),
        groq_url=os.environ.get('GROQ_URL', 'https://api.groq.com/openai/v1/chat/completions'),
        # chaque modèle a son propre quota gratuit chez Groq : les suivants servent de secours
        models=_list('GROQ_MODELS', 'openai/gpt-oss-120b,openai/gpt-oss-20b,qwen/qwen3.8-27b'),
        site_dir=Path(os.environ.get('SITE_DIR', ROOT / 'cameleon')).resolve(),
        env=env,
        allowed_origins=_list('ALLOWED_ORIGINS', '' if env == 'production' else 'http://localhost:8081,http://127.0.0.1:8081') + _list('_VERCEL_ORIGINS', vercel_origins),
        rate_per_min=_int('RATE_PER_MIN', 10),
        rate_burst=_int('RATE_BURST', 4),
        max_concurrent=_int('MAX_CONCURRENT', 8),
        max_concurrent_per_ip=_int('MAX_CONCURRENT_PER_IP', 2),
        upstream_timeout=float(os.environ.get('UPSTREAM_TIMEOUT', 20)),
        stream_idle_timeout=float(os.environ.get('STREAM_IDLE_TIMEOUT', 30)),
        max_body=_int('MAX_BODY', 64_000),
        max_context=_int('MAX_CONTEXT', 16_000),
        max_message=_int('MAX_MESSAGE', 1_500),
        max_turns=_int('MAX_TURNS', 6),
        max_tokens=_int('MAX_TOKENS', 700),
        log_level=os.environ.get('LOG_LEVEL', 'INFO').upper(),
        data_dir=Path(os.environ.get('DATA_DIR', ROOT / 'backend' / 'data')).resolve(),
    )
    if not s.site_dir.joinpath('index.html').is_file():
        raise SystemExit(f'SITE_DIR introuvable ou sans index.html : {s.site_dir}')
    if s.is_prod and not s.groq_api_key and not on_vercel:   # Vercel : le site reste en ligne, le conseiller répond « indisponible »
        raise SystemExit('GROQ_API_KEY manquante : le conseiller ne peut pas démarrer en production.')
    if s.is_prod and not s.allowed_origins:
        raise SystemExit('ALLOWED_ORIGINS manquante en production (ex. https://cameleon.exemple.fr).')
    return s
