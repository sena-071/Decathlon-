"""Protections : limite de débit, concurrence, origine des requêtes, en-têtes HTTP.

Les compteurs sont en mémoire : l'application tourne en un seul processus
asynchrone (un worker uvicorn suffit, l'attente de Groq ne bloque rien). Pour
plusieurs instances, il faudrait un stockage partagé (Redis) : voir README.
"""
from __future__ import annotations

import hashlib
import time
from collections import defaultdict

# ---------------------------------------------------------------- débit
class RateLimiter:
    """Seau à jetons par client : `rate` requêtes par minute, rafale `burst`."""

    def __init__(self, rate_per_min: int, burst: int):
        self.rate = rate_per_min / 60.0
        self.burst = max(1, burst)
        self.buckets: dict[str, tuple[float, float]] = {}
        self._last_prune = time.monotonic()

    def hit(self, key: str) -> float:
        """0 si la requête passe, sinon le nombre de secondes à attendre."""
        now = time.monotonic()
        tokens, stamp = self.buckets.get(key, (float(self.burst), now))
        tokens = min(self.burst, tokens + (now - stamp) * self.rate)
        if tokens >= 1:
            self.buckets[key] = (tokens - 1, now)
            wait = 0.0
        else:
            self.buckets[key] = (tokens, now)
            wait = (1 - tokens) / self.rate if self.rate else 60.0
        if now - self._last_prune > 300:          # évite que la table grossisse indéfiniment
            self._last_prune = now
            idle = self.burst / self.rate if self.rate else 600
            self.buckets = {k: v for k, v in self.buckets.items() if now - v[1] < idle}
        return wait


class PerKeyCounter:
    """Nombre de réponses en cours par client."""

    def __init__(self, limit: int):
        self.limit = limit
        self.n: dict[str, int] = defaultdict(int)

    def acquire(self, key: str) -> bool:
        if self.n[key] >= self.limit:
            return False
        self.n[key] += 1
        return True

    def release(self, key: str) -> None:
        self.n[key] -= 1
        if self.n[key] <= 0:
            self.n.pop(key, None)


# ---------------------------------------------------------------- identité
def anon(ip: str) -> str:
    """Empreinte courte de l'adresse pour les journaux (pas d'adresse IP en clair)."""
    return hashlib.sha256(('cameleon:' + ip).encode()).hexdigest()[:10]


def origin_allowed(origin: str | None, referer: str | None, allowed: list[str], strict: bool) -> bool:
    """Un navigateur envoie toujours Origin sur un POST : on vérifie qu'il vient du site.
    En production, une requête sans Origin ni Referer est refusée."""
    src = origin or ''
    if not src and referer:
        parts = referer.split('/')
        src = '/'.join(parts[:3]) if len(parts) >= 3 else ''
    if not src:
        return not strict
    return src.rstrip('/') in {a.rstrip('/') for a in allowed}


# ---------------------------------------------------------------- en-têtes
CSP = "; ".join([
    "default-src 'self'",
    "script-src 'self'",
    # attributs style="" générés par le site (variables de couleur, positions)
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self'",
    "img-src 'self' data:",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
])


class SecurityHeaders:
    """Middleware ASGI pur (compatible avec les réponses en flux)."""

    def __init__(self, app, prod: bool):
        self.app = app
        self.headers = [
            (b'content-security-policy', (CSP + ("; upgrade-insecure-requests" if prod else '')).encode()),
            (b'x-content-type-options', b'nosniff'),
            (b'referrer-policy', b'strict-origin-when-cross-origin'),
            (b'permissions-policy', b'camera=(), microphone=(), geolocation=(), payment=(), usb=()'),
            (b'cross-origin-opener-policy', b'same-origin'),
            (b'x-frame-options', b'DENY'),
        ]

    async def __call__(self, scope, receive, send):
        if scope['type'] != 'http':
            return await self.app(scope, receive, send)

        async def send_h(msg):
            if msg['type'] == 'http.response.start':
                present = {k.lower() for k, _ in msg.get('headers', [])}
                msg['headers'] = list(msg.get('headers', [])) + [h for h in self.headers if h[0] not in present]
            await send(msg)

        await self.app(scope, receive, send_h)
