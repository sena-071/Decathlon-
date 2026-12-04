"""Point d'entrée Vercel : l'application FastAPI complète (site + /api).

Vercel détecte FastAPI et sert `app`. Variables à définir dans le projet
Vercel : GROQ_API_KEY (obligatoire pour le conseiller). Les adresses du
déploiement sont autorisées automatiquement (voir backend/app/config.py).
"""
from backend.app.main import create_app

app = create_app()
