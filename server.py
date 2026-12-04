#!/usr/bin/env python3
"""Caméléon — lancement en développement : .venv/bin/python server.py [port]

Démarre la même application que la production (backend/app/main.py), avec la
configuration de développement (fichier .env, origines localhost autorisées).
En production, utiliser Docker (docker compose up -d) ou le service systemd :
voir README-PRODUCTION.md.
"""
import os
import sys

try:
    import uvicorn
except ImportError:
    sys.exit("Dépendances absentes. Une seule fois :\n  python3 -m venv .venv && .venv/bin/pip install -r backend/requirements-dev.txt\n"
             "puis : .venv/bin/python server.py")

if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8081
    os.environ.setdefault('APP_ENV', 'development')
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    print(f'Caméléon (développement) : http://localhost:{port}/')
    uvicorn.run('backend.app.main:create_app', factory=True, host=os.environ.get('HOST', '127.0.0.1'), port=port,
                proxy_headers=False, server_header=False, access_log=False)
