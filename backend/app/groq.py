"""Client Groq : ouverture du flux avec bascule entre modèles, lecture du texte seul."""
from __future__ import annotations

import json
import logging
from dataclasses import dataclass, field
from typing import AsyncIterator

import httpx

from .config import Settings

log = logging.getLogger('cameleon.groq')


class UpstreamError(Exception):
    """Échec côté Groq, avec le statut à renvoyer au navigateur et un message sans détail interne."""

    def __init__(self, status: int, message: str, retry_after: int = 0):
        super().__init__(message)
        self.status, self.message, self.retry_after = status, message, retry_after


@dataclass
class Stream:
    response: httpx.Response
    model: str
    usage: dict = field(default_factory=dict)

    async def text(self) -> AsyncIterator[str]:
        """Ne transmet que le texte de la réponse (jamais le raisonnement interne du modèle)."""
        async for line in self.response.aiter_lines():
            if not line.startswith('data:'):
                continue
            data = line[5:].strip()
            if data == '[DONE]':
                break
            try:
                chunk = json.loads(data)
            except ValueError:
                continue
            if 'error' in chunk:
                raise UpstreamError(502, 'La réponse a été interrompue. Réessayez.')
            usage = (chunk.get('x_groq') or {}).get('usage') or chunk.get('usage')
            if usage:
                self.usage = usage
            try:
                delta = chunk['choices'][0]['delta'].get('content') or ''
            except (KeyError, IndexError, TypeError):
                continue
            if delta:
                yield delta

    async def aclose(self) -> None:
        await self.response.aclose()


def _payload(model: str, s: Settings, messages: list[dict]) -> dict:
    p = {'model': model, 'stream': True, 'temperature': 0.4, 'max_completion_tokens': s.max_tokens, 'messages': messages}
    # les modèles gpt-oss raisonnent avant de répondre : effort réduit et raisonnement non transmis
    p.update({'reasoning_effort': 'low', 'include_reasoning': False} if model.startswith('openai/') else {'reasoning_format': 'hidden'})
    return p


async def open_stream(client: httpx.AsyncClient, s: Settings, messages: list[dict]) -> Stream:
    """Essaie chaque modèle dans l'ordre. Bascule sur quota épuisé, panne ou modèle retiré."""
    resp, model = await _send(client, s, lambda m: _payload(m, s, messages), stream=True)
    return Stream(resp, model)


async def complete_json(client: httpx.AsyncClient, s: Settings, messages: list[dict], max_tokens: int = 1600) -> tuple[dict, str, dict]:
    """Réponse complète au format JSON (réécriture de fiche, classement d'avis).
    Renvoie (objet, modèle, usage). Un JSON invalide fait passer au modèle suivant."""
    def payload(m):
        p = _payload(m, s, messages)
        p.update(stream=False, max_completion_tokens=max_tokens, temperature=0.2, response_format={'type': 'json_object'})
        return p
    tried: list[str] = []
    while True:
        models = [m for m in s.models if m not in tried]
        if not models:
            raise UpstreamError(502, 'Le conseiller est momentanément indisponible. Réessayez dans un instant.')
        resp, model = await _send(client, s, payload, stream=False, models=models)
        tried.append(model)
        try:
            body = resp.json()
            obj = json.loads(body['choices'][0]['message']['content'])
            if isinstance(obj, dict):
                return obj, model, body.get('usage') or {}
        except (ValueError, KeyError, IndexError, TypeError):
            pass
        log.warning('groq_bad_json', extra={'model': model})


async def _send(client, s: Settings, payload, stream: bool, models: list[str] | None = None):
    if not s.groq_api_key:
        raise UpstreamError(503, 'Le conseiller n\'est pas configuré sur ce serveur.')
    headers = {'Authorization': 'Bearer ' + s.groq_api_key, 'Accept': 'text/event-stream', 'User-Agent': 'cameleon/1.0'}
    wait = 0
    for model in models or s.models:
        req = client.build_request('POST', s.groq_url, json=payload(model), headers=headers)
        try:
            resp = await client.send(req, stream=stream)
        except httpx.TimeoutException:
            log.warning('groq_timeout', extra={'model': model})
            continue
        except httpx.HTTPError as e:
            log.warning('groq_network', extra={'model': model, 'err': type(e).__name__})
            continue
        if resp.status_code == 200:
            return resp, model
        status = resp.status_code
        ra = resp.headers.get('retry-after')
        await resp.aread(); await resp.aclose()
        log.warning('groq_status', extra={'model': model, 'status': status})
        if status in (401, 403):
            # clé invalide ou révoquée : inutile d'essayer les autres modèles
            log.error('groq_auth', extra={'status': status})
            raise UpstreamError(503, 'Le conseiller est momentanément indisponible.')
        if status == 429:
            try:
                w = int(float(ra or 0)) + 1
            except ValueError:
                w = 20
            wait = min(wait or w, w)
        # 400 (paramètre refusé par ce modèle), 404 (modèle retiré), 429, 5xx : modèle suivant
    if wait:
        raise UpstreamError(429, f'Le conseiller reçoit beaucoup de questions : réessayez dans {wait} s.', wait)
    raise UpstreamError(502, 'Le conseiller est momentanément indisponible. Réessayez dans un instant.')
