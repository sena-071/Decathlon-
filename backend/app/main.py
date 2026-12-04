"""Caméléon — application de production.

- sert le site statique (cameleon/) avec cache, compression et en-têtes de sécurité ;
- /api/chat : conseiller en flux (SSE), relayé vers Groq ; la clé ne quitte jamais le serveur ;
- /api/health (vivacité) et /api/ready (prêt à répondre) pour l'orchestrateur.

Lancement : uvicorn --factory backend.app.main:create_app --host 0.0.0.0 --port 8081 --proxy-headers
"""
from __future__ import annotations

import asyncio
import json
import os
import logging
import time
import uuid
from contextlib import asynccontextmanager
from typing import Literal

import httpx
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse, StreamingResponse
from pydantic import BaseModel, Field, ValidationError
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.middleware.gzip import GZipMiddleware
from starlette.staticfiles import StaticFiles

from . import logs
from .config import Settings, load_settings
from .catalog import Catalog
from .groq import UpstreamError, open_stream
from .lecture import Lecture
from .prompts import system_prompt
from .security import PerKeyCounter, RateLimiter, SecurityHeaders, anon, origin_allowed

log = logging.getLogger('cameleon')


# ---------------------------------------------------------------- schéma de la requête
def chat_model(s: Settings):
    class Msg(BaseModel):
        role: Literal['user', 'assistant']
        content: str = Field(min_length=1, max_length=s.max_message * 2)   # réponses de l'assistant un peu plus longues

    class ChatIn(BaseModel):
        level: Literal['debutant', 'intermediaire', 'expert'] = 'intermediaire'
        context: str = Field(default='', max_length=s.max_context)
        messages: list[Msg] = Field(min_length=1, max_length=40)   # au-delà de max_turns, l'historique est tronqué ci-dessous

    return ChatIn


def err(status: int, message: str, **headers) -> JSONResponse:
    return JSONResponse({'error': message}, status_code=status, headers={'Cache-Control': 'no-store', **headers})


# ---------------------------------------------------------------- fichiers statiques
class SiteFiles(StaticFiles):
    """Cache adapté à un site sans empreinte dans les noms de fichiers :
    HTML, CSS et JS sont revalidés (ETag), les images et polices gardées 7 jours."""

    async def get_response(self, path, scope):
        resp = await super().get_response(path, scope)
        p = path.lower()
        if resp.status_code in (200, 304):
            if p.endswith(('.webp', '.jpg', '.jpeg', '.png', '.svg', '.avif', '.woff2', '.ico')):
                resp.headers['Cache-Control'] = 'public, max-age=604800'
            else:
                resp.headers['Cache-Control'] = 'no-cache'
        return resp


class AccessLog:
    """Journal des appels /api (méthode, chemin, statut, durée). ASGI pur : n'interfère pas avec les flux."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope['type'] != 'http' or not scope['path'].startswith('/api/') or scope['path'] == '/api/health':
            return await self.app(scope, receive, send)
        t0, status = time.monotonic(), [0]

        async def send_s(msg):
            if msg['type'] == 'http.response.start':
                status[0] = msg['status']
            await send(msg)

        try:
            await self.app(scope, receive, send_s)
        finally:
            log.info('http', extra={'method': scope['method'], 'path': scope['path'], 'status': status[0],
                                    'ms': int((time.monotonic() - t0) * 1000)})



# ---------------------------------------------------------------- hébergement
ON_VERCEL = bool(os.environ.get('VERCEL'))


def client_ip(request: Request) -> str:
    """Adresse du visiteur. Sur Vercel, la plateforme la fournit dans x-real-ip
    (l'adresse de la connexion est celle du proxy, commune à tout le monde)."""
    if ON_VERCEL:
        ip = request.headers.get('x-real-ip') or (request.headers.get('x-forwarded-for') or '').split(',')[0].strip()
        if ip:
            return ip
    return request.client.host if request.client else 'inconnu'


def http_client(app: FastAPI) -> httpx.AsyncClient:
    """Client HTTP partagé, créé au démarrage ; recréé à la demande si l'hébergeur
    (fonction serverless) n'a pas exécuté le cycle de démarrage."""
    c = getattr(app.state, 'http', None)
    if c is None or c.is_closed:
        c = app.state.http = httpx.AsyncClient(timeout=app.state.http_timeout, transport=app.state.http_transport,
                                               limits=app.state.http_limits)
    return c

# ---------------------------------------------------------------- application
def create_app(settings: Settings | None = None, transport: httpx.AsyncBaseTransport | None = None) -> FastAPI:
    s = settings or load_settings()
    logs.setup(s.log_level)
    ChatIn = chat_model(s)
    limiter = RateLimiter(s.rate_per_min, s.rate_burst)
    per_ip = PerKeyCounter(s.max_concurrent_per_ip)
    slots = asyncio.Semaphore(s.max_concurrent)
    # lecture adaptée : limite à part, plus large (feuilleter le catalogue ne doit pas bloquer le conseiller)
    lec_limiter = RateLimiter(s.rate_per_min * 3, s.rate_burst * 3)
    catalog = Catalog(s.site_dir)
    lecture = Lecture(s, catalog)

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        app.state.http = None
        http_client(app)
        log.info('start', extra={'env': s.env, 'models': s.models, 'site': str(s.site_dir), 'assistant': bool(s.groq_api_key)})
        yield
        await app.state.http.aclose()
        log.info('stop')

    app = FastAPI(title='Caméléon', lifespan=lifespan, docs_url=None if s.is_prod else '/api/docs', swagger_ui_oauth2_redirect_url=None,
                  redoc_url=None, openapi_url=None if s.is_prod else '/api/openapi.json')
    app.state.http_timeout = httpx.Timeout(connect=s.upstream_timeout, read=s.stream_idle_timeout, write=10, pool=5)
    app.state.http_transport = transport
    app.state.http_limits = httpx.Limits(max_connections=s.max_concurrent + 4, max_keepalive_connections=s.max_concurrent)

    # ---- erreurs : toujours du JSON sur /api, jamais de trace interne
    @app.exception_handler(StarletteHTTPException)
    async def http_error(request: Request, exc: StarletteHTTPException):
        msg = {404: 'Introuvable.', 405: 'Méthode non autorisée.'}.get(exc.status_code, 'Erreur.')
        return err(exc.status_code, msg)

    @app.exception_handler(RequestValidationError)
    async def bad_request(request: Request, exc):
        return err(400, 'Requête invalide.')

    @app.exception_handler(Exception)
    async def crash(request: Request, exc: Exception):
        log.exception('unhandled', extra={'path': request.url.path})
        return err(500, 'Erreur interne.')

    # ---- sondes
    @app.get('/api/health')
    async def health():
        return JSONResponse({'status': 'ok'}, headers={'Cache-Control': 'no-store'})

    @app.get('/api/ready')
    async def ready():
        ok = bool(s.groq_api_key)
        return JSONResponse({'status': 'ready' if ok else 'degraded', 'assistant': ok, 'models': s.models},
                            status_code=200 if ok else 503, headers={'Cache-Control': 'no-store'})

    # ---- fiche adaptée au niveau (débutant / expert) et avis classés
    @app.get('/api/lecture/{key}')
    async def lecture_view(key: str, request: Request, usage: str = ''):
        p = catalog.get(key)
        if not p:
            return err(404, 'Produit introuvable.')
        if usage and usage not in dict(p.usages):
            return err(400, 'Usage inconnu pour ce produit.')
        headers = {'Cache-Control': 'private, no-cache'}
        hit = await lecture.get(http_client(request.app), p, usage, generate=False)
        if hit:
            return JSONResponse(hit, headers=headers)
        # génération : réservée aux pages du site, limitée par adresse
        ip = client_ip(request)
        site = request.headers.get('sec-fetch-site')
        if site not in (None, 'same-origin') or not origin_allowed(request.headers.get('origin'), request.headers.get('referer'), s.allowed_origins, s.is_prod):
            return err(403, 'Origine non autorisée.')
        wait = lec_limiter.hit(ip)
        if wait:
            w = int(wait) + 1
            return err(429, f'Trop de demandes : réessayez dans {w} s.', **{'Retry-After': str(w)})
        if not per_ip.acquire(ip):
            return err(429, 'Une adaptation est déjà en cours.', **{'Retry-After': '3'})
        try:
            try:
                await asyncio.wait_for(slots.acquire(), timeout=10)
            except asyncio.TimeoutError:
                return err(503, 'Service très sollicité : réessayez dans un instant.', **{'Retry-After': '10'})
            try:
                return JSONResponse(await lecture.get(http_client(request.app), p, usage), headers=headers)
            except UpstreamError as e:
                log.warning('lecture_failed', extra={'product': key, 'status': e.status})
                return err(e.status, e.message, **({'Retry-After': str(e.retry_after)} if e.retry_after else {}))
            finally:
                slots.release()
        finally:
            per_ip.release(ip)

    # ---- conseiller
    @app.post('/api/chat')
    async def chat(request: Request):
        ip = client_ip(request)
        who = anon(ip)
        rid = uuid.uuid4().hex[:12]
        if not origin_allowed(request.headers.get('origin'), request.headers.get('referer'), s.allowed_origins, s.is_prod):
            log.warning('origin_refused', extra={'rid': rid, 'client': who, 'origin': request.headers.get('origin')})
            return err(403, 'Origine non autorisée.')
        if 'application/json' not in (request.headers.get('content-type') or ''):
            return err(415, 'Format attendu : JSON.')
        # taille : en-tête puis lecture plafonnée (protège aussi des envois sans Content-Length)
        try:
            if int(request.headers.get('content-length') or 0) > s.max_body:
                return err(413, 'Question trop longue.')
        except ValueError:
            return err(400, 'Requête invalide.')
        body = bytearray()
        async for part in request.stream():
            body += part
            if len(body) > s.max_body:
                return err(413, 'Question trop longue.')
        try:
            data = ChatIn.model_validate_json(bytes(body))
        except ValidationError:
            return err(400, 'Requête invalide.')
        if data.messages[-1].role != 'user':
            return err(400, 'Requête invalide.')
        # débit et concurrence
        wait = limiter.hit(ip)
        if wait:
            w = int(wait) + 1
            log.info('rate_limited', extra={'rid': rid, 'client': who, 'wait': w})
            return err(429, f'Vous posez beaucoup de questions : réessayez dans {w} s.', **{'Retry-After': str(w)})
        if not per_ip.acquire(ip):
            return err(429, 'Une réponse est déjà en cours : attendez qu\'elle se termine.', **{'Retry-After': '5'})
        released = False

        def release():
            nonlocal released
            if not released:
                released = True
                per_ip.release(ip)

        try:
            await asyncio.wait_for(slots.acquire(), timeout=10)
        except asyncio.TimeoutError:
            release()
            log.warning('saturated', extra={'rid': rid})
            return err(503, 'Le conseiller est très sollicité : réessayez dans un instant.', **{'Retry-After': '10'})

        messages = [{'role': 'system', 'content': system_prompt(data.level, data.context)}] + \
                   [m.model_dump() for m in data.messages[-s.max_turns:]]
        t0 = time.monotonic()
        try:
            stream = await open_stream(http_client(request.app), s, messages)
        except UpstreamError as e:
            slots.release(); release()
            log.warning('chat_failed', extra={'rid': rid, 'client': who, 'status': e.status, 'ms': int((time.monotonic() - t0) * 1000)})
            return err(e.status, e.message, **({'Retry-After': str(e.retry_after)} if e.retry_after else {}))

        async def events():
            first, chars, outcome = None, 0, 'ok'
            try:
                yield ': ok\n\n'    # ouvre le flux tout de suite, même derrière un proxy
                async for t in stream.text():
                    if first is None:
                        first = time.monotonic()
                    chars += len(t)
                    yield 'data: ' + json.dumps({'t': t}, ensure_ascii=False) + '\n\n'
                yield 'data: [DONE]\n\n'
            except UpstreamError as e:
                outcome = 'upstream_error'
                yield 'data: ' + json.dumps({'error': e.message}, ensure_ascii=False) + '\n\n'
            except httpx.HTTPError:
                outcome = 'upstream_cut'
                yield 'data: ' + json.dumps({'error': 'La réponse a été interrompue. Réessayez.'}, ensure_ascii=False) + '\n\n'
            except asyncio.CancelledError:
                outcome = 'client_left'      # la personne a fermé le panneau ou posé une autre question
                raise
            finally:
                await stream.aclose()
                slots.release(); release()
                u = stream.usage or {}
                log.info('chat', extra={'rid': rid, 'client': who, 'niveau': data.level, 'model': stream.model, 'outcome': outcome,
                                        'ms': int((time.monotonic() - t0) * 1000),
                                        'ttft_ms': int((first - t0) * 1000) if first else None, 'chars': chars,
                                        'tokens_in': u.get('prompt_tokens'), 'tokens_out': u.get('completion_tokens')})

        return StreamingResponse(events(), media_type='text/event-stream', headers={
            'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no', 'X-Request-Id': rid})

    @app.api_route('/api/{rest:path}', methods=['GET', 'POST', 'PUT', 'PATCH', 'DELETE'])
    async def api_404(rest: str):
        return err(404, 'Introuvable.')

    # ---- site (en dernier : toutes les autres routes ont priorité)
    app.mount('/', SiteFiles(directory=s.site_dir, html=True), name='site')

    # ---- middlewares (le dernier ajouté s'exécute en premier)
    app.add_middleware(GZipMiddleware, minimum_size=1024)
    app.add_middleware(SecurityHeaders, prod=s.is_prod)

    app.add_middleware(AccessLog)

    return app


