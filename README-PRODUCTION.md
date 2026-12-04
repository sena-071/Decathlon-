# Caméléon : mise en production

Le site (`cameleon/`) et son conseiller IA sont servis par une seule application
Python (FastAPI + uvicorn), placée derrière Caddy qui gère le HTTPS.

```
navigateur ──HTTPS──► Caddy (certificat auto, HSTS, HTTP/2-3)
                        │
                        ▼
                     app :8081  (FastAPI, utilisateur sans droits, disque en lecture seule)
                        ├── /            site statique (cache, gzip, en-têtes de sécurité)
                        ├── /api/chat    conseiller, réponse en flux (SSE) ──► Groq
                        ├── /api/lecture fiche adaptée débutant / expert + avis classés ──► Groq (cache)
                        ├── /api/health  vivacité
                        └── /api/ready   prêt (clé configurée)
```

La clé Groq reste sur le serveur : elle n'est ni dans le site, ni dans l'image Docker.

## Déployer avec Docker (recommandé)

Prérequis : un serveur Linux avec Docker, un nom de domaine qui pointe vers lui,
ports 80 et 443 ouverts.

```bash
cp .env.example .env        # puis remplir GROQ_API_KEY et DOMAIN
chmod 600 .env
docker compose up -d --build
```

Caddy obtient le certificat Let's Encrypt au premier démarrage. Vérification :

```bash
curl https://VOTRE-DOMAINE/api/ready      # {"status":"ready",...}
docker compose ps                         # app « healthy », caddy « Up »
```

## Déployer sans Docker (systemd)

```bash
sudo useradd --system --home /opt/cameleon --shell /usr/sbin/nologin cameleon
sudo mkdir -p /opt/cameleon && sudo cp -r backend cameleon /opt/cameleon/
cd /opt/cameleon && sudo python3 -m venv .venv && sudo .venv/bin/pip install -r backend/requirements.txt
sudo install -m 600 /dev/null /etc/cameleon.env   # y écrire GROQ_API_KEY=… et ALLOWED_ORIGINS=https://VOTRE-DOMAINE
sudo cp deploy/cameleon.service /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now cameleon
```

L'application écoute alors sur `127.0.0.1:8081`. Placez devant un proxy HTTPS :
Caddy (reprendre `deploy/Caddyfile` en remplaçant `app:8081` par `127.0.0.1:8081`)
ou nginx (avec `proxy_buffering off;` sur `/api/chat` pour le flux).

## Fiche adaptée (niveau 4 du défi)

Sous la présentation de chaque produit, la section « Lue pour vous » réécrit la
fiche selon le niveau (débutant, intermédiaire ou expert) et l'usage choisi, en trois blocs :
**L'essentiel**, **Bénéfices en pratique** (débutant) ou **Fiche technique**
(expert), et **Avis pertinents**.

- **Source de vérité côté serveur.** Le modèle ne reçoit que les données lues par
  le serveur dans `cameleon/data/`, jamais un texte envoyé par le navigateur.
- **Deux niveaux, un seul appel.** Les vues débutant et expert sont produites
  ensemble : mêmes faits, mêmes limites. Changer de niveau est instantané.
- **Contrôle de fidélité.** Tout élément qui contient un nombre absent des
  données est retiré avant affichage (champ `dropped` dans les journaux).
- **Classement des avis.** Le modèle note chaque avis (pertinence pour l'usage,
  précision, public visé). Le serveur calcule l'ordre ; la note étoilée n'y entre
  pas. Les synthèses ne gardent que des identifiants d'avis existants.
- **Cache.** Une fiche est générée une fois par produit et par usage, puis servie
  depuis la mémoire. Les fiches des deux produits officiels sont pré-générées
  dans `backend/data/lecture-cache.json` et copiées dans l'image : la démonstration
  ne dépend pas du quota Groq. Modifier les données ou les consignes invalide le
  cache automatiquement.

```bash
.venv/bin/python -m backend.app.tools warm                    # pré-génère gravel et socks (tous usages)
.venv/bin/python -m backend.app.tools import-reviews avis.csv gravel
```

**Avis clients.** Les fichiers officiels du défi ne contiennent que la note
moyenne et le nombre d'avis, aucun commentaire : la fiche l'indique et n'invente
rien. Pour activer le tri, importez un export d'avis réels (CSV ou JSON ;
colonnes `id`, `texte`, `note`, `date`, `auteur`), puis relancez `warm` pour ce
produit et reconstruisez l'image.

## Sans compte

Le site n'a ni compte ni connexion. La fiche adaptée et le conseiller sont
ouverts à tous. Le niveau (débutant / intermédiaire / expert) reste dans le
navigateur. Le serveur ne dépose aucun cookie ; côté navigateur, un bandeau
demande l'accord avant d'écrire les deux cookies du site (`cameleon_consent`,
`cameleon_profil`), qui servent à estimer le niveau et ne sont jamais lus par le
serveur. Les limites de débit s'appliquent par adresse
IP, qui n'apparaît dans les journaux que sous forme d'empreinte. Compléter les
mentions entre crochets de `cameleon/confidentialite.html` (responsable,
contact, hébergeur).

## Configuration

Tout passe par des variables d'environnement (`.env` avec Docker,
`/etc/cameleon.env` avec systemd). Liste complète et valeurs par défaut :
`.env.example`.

| Variable | Rôle | Défaut |
|---|---|---|
| `GROQ_API_KEY` | clé Groq (obligatoire en production) | — |
| `DOMAIN` | domaine public (Docker / Caddy) | — |
| `ALLOWED_ORIGINS` | sites autorisés à appeler le conseiller | `https://DOMAIN` |
| `GROQ_MODELS` | modèles essayés dans l'ordre | gpt-oss-120b, gpt-oss-20b, qwen3.8-27b |
| `RATE_PER_MIN` / `RATE_BURST` | questions par minute et par visiteur / rafale | 10 / 4 |
| `MAX_CONCURRENT` / `MAX_CONCURRENT_PER_IP` | réponses simultanées | 8 / 2 |
| `UPSTREAM_TIMEOUT` / `STREAM_IDLE_TIMEOUT` | délais vers Groq (s) | 20 / 30 |
| `MAX_TOKENS` | longueur maximale d'une réponse | 700 |

En production, l'application refuse de démarrer si `GROQ_API_KEY` ou
`ALLOWED_ORIGINS` manque : une erreur de configuration se voit tout de suite.

## Exploitation

- **Journaux** : JSON, une ligne par évènement, sur la sortie standard
  (`docker compose logs -f app`, ou `journalctl -u cameleon -f`). Chaque
  question produit une ligne `chat` : modèle utilisé, issue (`ok`,
  `client_left`, `upstream_error`), durée, délai avant le premier mot, tokens.
  Aucun contenu de conversation n'est journalisé, et les adresses IP sont
  remplacées par une empreinte.
- **Mise à jour** : `docker compose up -d --build` (arrêt propre, 20 s maximum
  pour terminer les réponses en cours).
- **Changer la clé Groq** : modifier `.env`, puis `docker compose up -d`.
  Une clé révoquée donne une ligne `groq_auth` dans les journaux, et le
  conseiller affiche « momentanément indisponible » sans rien divulguer.
- **Quota Groq** : l'offre gratuite autorise 8 000 tokens par minute et par
  modèle. Une question en consomme 700 à 3 500 selon la page. Quand un modèle
  est saturé, le suivant prend le relais ; quand tous le sont, le visiteur
  voit le délai d'attente. Pour un trafic réel, passer à l'offre payante de Groq.

## Sécurité : ce qui est en place

- **Clé** : côté serveur uniquement ; erreurs de Groq jamais renvoyées telles quelles.
- **Conseiller** :
  - origine vérifiée (un autre site ne peut pas l'utiliser depuis le navigateur de ses visiteurs) ;
  - JSON validé, taille limitée ;
  - limite de débit et de concurrence par visiteur et globale ;
  - consignes fixées côté serveur ;
  - historique tronqué.
- **En-têtes** :
  - CSP stricte (aucun script externe ni en ligne) ;
  - HSTS, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy` ;
  - en-tête `Server` masqué.
- **Fichiers** : seul `cameleon/` est servi ; `.env`, le code et les tests sont inaccessibles (testé).
- **Conteneur** :
  - utilisateur sans droits, disque en lecture seule ;
  - aucune capacité Linux, `no-new-privileges` ;
  - mémoire et processus limités ;
  - journaux plafonnés.

## Limites connues

- **Une seule instance.** Les compteurs de débit sont en mémoire. Pour
  plusieurs instances, il faudrait les déplacer dans Redis. Un seul processus
  asynchrone suffit largement : les réponses passent leur temps à attendre Groq.
- **Contexte fourni par le navigateur.** Les données de la page (fiche,
  catalogue) sont construites par le navigateur, puis encadrées et limitées
  par le serveur. Quelqu'un qui contourne le site peut donc envoyer d'autres
  données, mais seulement pour ses propres réponses, dans la limite de débit
  et avec les consignes du serveur.
- **Panier, commande et réservation atelier.** Ils restent dans le navigateur,
  comme dans le prototype : aucune commande n'est transmise à un système réel.

## Tests

```bash
python3 -m venv .venv && .venv/bin/pip install -r backend/requirements-dev.txt
.venv/bin/python -m pytest backend/tests -q
```

27 tests, Groq simulé (aucun appel réel). Ils couvrent :

- fichiers statiques, cache et en-têtes ;
- accès à `.env` refusé ;
- flux de réponse sans raisonnement interne ;
- bascule de modèle, quotas épuisés, clé invalide, pannes, erreur en cours de flux ;
- origine refusée, format et taille de la requête, limite de débit ;
- historique tronqué ;
- fiche adaptée : deux vues, retrait des chiffres inventés, cache, refus, classement des avis indépendant de la note ;
- IA ouverte sans compte, aucun cookie posé par le serveur, routes de compte absentes ;
- configuration de production obligatoire.

## Développement local

```bash
.venv/bin/python server.py          # http://localhost:8081/ (lit le fichier .env)
```
