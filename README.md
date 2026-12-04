# Caméléon

Notre projet pour le défi Decathlon Digital « Description produit Caméléon », Nuit de l'Info 2026 (équipe 100% Vanill).

Site en ligne : https://decathlon-cameleon.vercel.app

## L'idée

Sur un site marchand, toutes les fiches produit se ressemblent. Une paire de chaussettes à 4 € a la même page qu'un vélo gravel à 1 150 €. On est partis de l'inverse : la fiche s'adapte au produit qu'elle présente, et aussi à la personne qui la lit.

Concrètement :

- chaque produit a ses propres couleurs, calculées à partir de son univers (vélo, rando, montagne…) et de la couleur du produit. Rien n'est réglé à la main produit par produit, ça marche pour les 102 références du catalogue ;
- les sections de la fiche changent selon le produit : guide des tailles et pression des pneus pour le vélo, lots et composition pour les chaussettes, etc. ;
- la section « Lue pour vous » réécrit la fiche pour un débutant, un intermédiaire ou un expert, et trie les avis selon ce qui est utile à ce niveau ;
- un conseiller (le petit robot en bas à droite) répond aux questions sur les produits et sur le site, au niveau choisi.

Le niveau, on peut le choisir avec le robot. Si on accepte les cookies à l'arrivée, le site le devine aussi tout seul : il regarde le niveau technique des fiches qu'on lit vraiment (au moins 8 secondes) et le vocabulaire des questions posées au conseiller. Après trois signaux, il range le catalogue et les fiches à ce niveau. Si on choisit soi-même, c'est ce choix qui compte. Si on refuse les cookies, rien n'est suivi et tout le reste marche pareil.

## Ce qu'il faut savoir sur les données

- Les deux fiches officielles du défi (vélo GRVL AF et chaussettes RS 100) utilisent les données fournies, prix en euros.
- Les 100 autres produits viennent du catalogue fourni, avec leurs prix d'origine en dollars. On ne les a pas convertis.
- Les fichiers du défi ne contiennent pas de texte d'avis, seulement la note et le nombre d'avis. Pour montrer le tri des avis, on a écrit quelques avis de démonstration. Ils sont marqués « avis fictif » partout où ils apparaissent.
- L'IA n'a le droit d'utiliser que les données du produit. Si elle sort un chiffre qui n'y figure pas, le serveur retire la phrase avant de l'afficher.

## Lancer le projet

Il faut Python 3.12 et une clé Groq (gratuite sur console.groq.com).

```bash
python3 -m venv .venv
.venv/bin/pip install -r backend/requirements-dev.txt
cp .env.example .env          # mettre la clé dans GROQ_API_KEY
.venv/bin/python server.py    # http://localhost:8081/
```

Sans clé, le site fonctionne quand même. Seul le conseiller répond qu'il n'est pas configuré.

Les tests :

```bash
.venv/bin/python -m pytest backend/tests -q
```

## Comment c'est rangé

```
cameleon/          le site (HTML, CSS, JS sans framework ni étape de build)
  js/theme.js      calcul des couleurs de chaque produit
  js/engine.js     données produit et choix des sections
  js/lecture.js    la section « Lue pour vous »
  js/assistant.js  le conseiller
  js/profil.js     bandeau cookies et estimation du niveau
backend/app/       serveur FastAPI : sert le site et relaie vers Groq
backend/data/      fiches pré-générées et avis de démonstration
app.py             point d'entrée pour Vercel
deploy/, Dockerfile, docker-compose.yml   pour un serveur à soi
```

La clé Groq ne sort jamais du serveur. Le navigateur appelle `/api/chat` et `/api/lecture`, et c'est le serveur qui parle à Groq.

## Mise en ligne

Le site tourne sur Vercel. Il suffit d'ajouter `GROQ_API_KEY` dans les variables d'environnement du projet, puis :

```bash
vercel deploy --prod
```

Pour l'héberger sur un serveur à soi (Docker + Caddy, ou systemd), tout est expliqué dans [README-PRODUCTION.md](README-PRODUCTION.md), avec la liste des réglages et les limites connues.

## Accessibilité

On a voulu que le site reste lisible pour tout le monde : panneau « Aa » avec police très lisible, contraste renforcé, taille du texte, lecture à voix haute des fiches, règle de lecture, et un réglage pour couper les animations (le site suit aussi le réglage du système). Les couleurs générées pour chaque produit sont vérifiées pour garder un contraste suffisant.

## Ce qui n'est pas réel

Le panier, la commande et la réservation atelier restent dans le navigateur. Aucune commande n'est envoyée nulle part : c'est un prototype.
