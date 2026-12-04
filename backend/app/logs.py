"""Journaux JSON sur une ligne (lisibles par Docker, journald, Loki…).
Aucun contenu de conversation n'est journalisé, et les adresses IP sont remplacées par une empreinte."""
from __future__ import annotations

import json
import logging
import sys
import time

_STD = set(logging.LogRecord('', 0, '', 0, '', None, None).__dict__) | {'message', 'asctime'}


class JsonFormatter(logging.Formatter):
    def format(self, r: logging.LogRecord) -> str:
        out = {'t': time.strftime('%Y-%m-%dT%H:%M:%S', time.gmtime(r.created)) + f'.{int(r.msecs):03d}Z',
               'level': r.levelname.lower(), 'logger': r.name, 'event': r.getMessage()}
        out.update({k: v for k, v in r.__dict__.items() if k not in _STD and k not in out})   # un champ ne peut pas masquer t/level/event
        if r.exc_info:
            out['exc'] = self.formatException(r.exc_info)
        return json.dumps(out, ensure_ascii=False, default=str)


def setup(level: str) -> None:
    h = logging.StreamHandler(sys.stdout)
    h.setFormatter(JsonFormatter())
    root = logging.getLogger()
    root.handlers[:] = [h]
    root.setLevel(level)
    # le journal d'accès d'uvicorn contient les adresses IP : on le remplace par le nôtre
    logging.getLogger('uvicorn.access').disabled = True
    for name in ('uvicorn', 'uvicorn.error'):
        logging.getLogger(name).handlers[:] = []
        logging.getLogger(name).propagate = True
    logging.getLogger('httpx').setLevel('WARNING')
