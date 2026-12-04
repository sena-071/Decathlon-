# Caméléon — image de production (site + conseiller).
# Construction : docker build -t cameleon .
# La clé Groq n'est jamais copiée dans l'image : elle est fournie au lancement (variable d'environnement).
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    APP_ENV=production \
    # en-têtes X-Forwarded-* acceptés uniquement depuis ces adresses (le proxy HTTPS)
    FORWARDED_ALLOW_IPS=127.0.0.1

WORKDIR /srv
COPY backend/requirements.txt backend/requirements.txt
RUN pip install --no-cache-dir -r backend/requirements.txt

COPY backend/__init__.py backend/__init__.py
COPY backend/app backend/app
# fiches adaptées pré-générées et avis importés (python -m backend.app.tools)
COPY backend/data backend/data
COPY cameleon cameleon

# utilisateur sans droits ; le code et le site restent en lecture seule pour lui
RUN useradd --system --uid 10001 --no-create-home --shell /usr/sbin/nologin app
USER 10001

EXPOSE 8081
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD python -c "import urllib.request,sys; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:8081/api/health', timeout=2).status == 200 else 1)"

# un seul worker : tout est asynchrone, et les limites de débit restent cohérentes (mémoire partagée)
CMD ["uvicorn", "--factory", "backend.app.main:create_app", \
     "--host", "0.0.0.0", "--port", "8081", \
     "--proxy-headers", "--no-server-header", "--no-access-log", \
     "--timeout-keep-alive", "15", "--timeout-graceful-shutdown", "20"]
