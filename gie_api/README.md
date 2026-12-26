# GIE API

Backend REST de la plateforme GIE (Gestion Intégrée des Entreprises) : administration plateforme,
espace entreprise (RH, CRM, facturation, produits, projets, administration, finance Quitus) et portail employé.

- Node.js 20+ · Express 5 · JWT (cookie HttpOnly ou Bearer) · bcrypt · Swagger
- Base : **SQLite** en local (`better-sqlite3`), **PostgreSQL** dès que `DATABASE_URL` est défini
- Documentation complète des endpoints et guide d'intégration : [`docs/API_INTEGRATION.md`](docs/API_INTEGRATION.md)

## Installation locale

```bash
cd gie_api
npm install
cp .env.example .env          # renseigner au moins SEED_SUPER_ADMIN_PASSWORD
npm run demo:reset            # base de démonstration (seed + paie / CA fictifs)
npm run dev                   # http://localhost:3002 (rechargement automatique)
```

Pour repartir d'une base SQLite vide :

```bash
rm -f data/gie.sqlite data/gie.sqlite-wal data/gie.sqlite-shm
npm run demo:reset
```

L'API écoute sur `http://localhost:3002`. Documentation interactive (hors production) :

| URL | Contenu |
|---|---|
| [http://localhost:3002/api/docs](http://localhost:3002/api/docs) | Swagger UI |
| `GET /api/openapi.json` | Spécification OpenAPI (générée par `swagger-jsdoc` depuis les commentaires `@openapi`) |
| `GET /api/permissions/matrix` | Matrice rôles × modules |
| `GET /api/health` | Santé (toujours active) |

## Comptes de démonstration

Après `npm run seed` ou `npm run demo:reset`. **La connexion se fait uniquement par e-mail.**

| Profil | E-mail | Mot de passe | Page de connexion |
|---|---|---|---|
| Super-admin GIE | `admin.gie@k-polygone.fr` | valeur de `SEED_SUPER_ADMIN_PASSWORD` | `/login` |
| Admin entreprise | `admin@gie-platform.com` | `admin123` | `/login` ou `/connexxionn` |
| Employé (Jeanne Dubois) | `jeanne@gmail.com` | `employe123` | `/login` ou `/connexxionn` |

`npm run seed:minimal` et `npm run seed:demo` sont des alias de `npm run seed`.

## Scripts npm

| Script | Rôle |
|---|---|
| `dev` / `start` | Lancer l'API (avec / sans rechargement) |
| `seed` (`seed:demo`, `seed:minimal`) | Super-admin + entreprise démo + données (**destructif**) |
| `demo:prepare` | Bulletins de paie et chiffre d'affaires fictifs |
| `demo:reset` | `seed` + `demo:prepare` (**destructif**) |
| `create-super-admin` | Premier super-admin sur une base vierge (**non destructif**) |
| `db:migrate:pg` | Appliquer seules les migrations PostgreSQL |
| `db:copy-to-pg` | Copier une base SQLite vers PostgreSQL |
| `paie:recalc` | Recalculer les bulletins existants |
| `test` | Tests d'intégration (API lancée et base de démo chargée) |
| `test:db` / `test:pg` | Tests de la couche base (SQLite / PostgreSQL) |

### Garde-fous

`seed`, `seed:demo`, `demo:reset`, `demo:prepare` et `purge-pg` refusent de s'exécuter si
`NODE_ENV=production`, ou si `DATABASE_URL` est défini sans `ALLOW_DESTRUCTIVE_SEED=yes`.
La route `POST /api/demo/reset` n'est jamais montée en production.

## Production

Base vierge uniquement (aucune donnée de démo, rien n'est supprimé) :

```bash
SUPER_ADMIN_PASSWORD="<mot-de-passe-fort>" npm run create-super-admin
```

Sur une base existante, ne lancez aucune commande d'initialisation : les nouvelles migrations
s'appliquent au démarrage.

Variables obligatoires en production : `NODE_ENV=production`, `JWT_SECRET` (≥ 32 caractères,
`openssl rand -hex 32`), `CORS_ORIGIN`, `APP_PUBLIC_URL`, `DATABASE_URL` (recommandé). Toutes les
variables sont commentées dans [`.env.example`](.env.example).

Guides de déploiement :

- serveur (Docker ou Nginx + PM2) : [`gie_platform/src/docs/DEPLOY_RH.md`](../gie_platform/src/docs/DEPLOY_RH.md) ;
- démo Vercel : [`gie_platform/src/docs/DEPLOY_DEMO.md`](../gie_platform/src/docs/DEPLOY_DEMO.md).

## Sécurité en bref

- Session : cookie HttpOnly `gie_session` (navigateur) ou `Authorization: Bearer` (outils, intégrations).
- Anti-CSRF : en-tête `X-Requested-With` exigé sur les écritures authentifiées par cookie.
- Révocation des sessions au changement de mot de passe ou à la désactivation du compte.
- Mot de passe temporaire à changer avant tout accès (`PASSWORD_CHANGE_REQUIRED`).
- Limites de débit (connexion, mot de passe oublié, formulaires publics, plafond global).
- Erreurs 5xx masquées en production (message générique + `errorId` à retrouver dans les logs).

## Intégrations

| Intégration | Configuration | Documentation |
|---|---|---|
| Quitus (comptabilité) | `QUITUS_API_URL`, `QUITUS_EMAIL`, `QUITUS_PASSWORD`, `QUITUS_INGEST_SECRET` | [`docs/QUITUS_SYNC_MERES_FILIALES.md`](docs/QUITUS_SYNC_MERES_FILIALES.md), [`docs/QUITUS_CHANGEMENT_EMAIL_ADMIN.md`](docs/QUITUS_CHANGEMENT_EMAIL_ADMIN.md) |
| Paiement KPPAY (webhook) | `KPPAY_WEBHOOK_SECRET` | [`docs/API_INTEGRATION.md` §12.1](docs/API_INTEGRATION.md#121-webhook-de-paiement-kppay) |
| E-mails (invitations, liens de paiement, relances) | `MAIL_PROVIDER=resend` + `RESEND_API_KEY`, ou `SMTP_*` | `.env.example` |
| Taux de change | `EXCHANGE_RATES_URL`, `EXCHANGE_RATES_TTL_MINUTES` | `.env.example` |

À la création d'un compte, les accès partent aussitôt par e-mail et l'écran affiche seulement l'adresse
destinataire. Le mot de passe temporaire n'est renvoyé par l'API que si aucune messagerie n'est configurée.

## Structure

```
gie_api/
├── server.prod.js        # Production Docker : sert le front (dist) + l'API sur le même port
├── src/
│   ├── index.js / app.js # Démarrage, middlewares, montage des routes
│   ├── config.js         # Variables d'environnement
│   ├── db/               # Client SQLite / PostgreSQL, migrations (pg/migrations/*.sql)
│   ├── middleware/       # auth, groupAuth, rateLimits, maintenance, erreurs
│   ├── routes/           # admin, auth, rh, crm, factures, produits, projets, employee, group, settings, public, internal…
│   ├── services/         # Logique métier + accès SQL
│   ├── domain/           # Règles (paie, soldes de congés, effectifs)
│   ├── constants/        # Rôles, types d'entreprise, préréglages fiscaux
│   └── docs/             # Swagger, matrice des permissions
├── scripts/              # Seed, migrations, tests
└── docs/                 # Documentation (intégration API, Quitus)
```

## Tests

API lancée sur une base de **démonstration** (jamais la production : les tests créent et modifient
des données), puis :

```bash
npm test
```

Couvre la connexion et les accueils des trois portails, la sécurité (CSRF, révocation, limites),
la RH, la paie, les effectifs, les offres, le cycle de vie Quitus et la consultation « connecté en
tant que ». Variable `API_BASE_URL` pour cibler une autre instance (défaut `http://localhost:3002/api`).

## Frontend

Dans `gie_platform/.env` :

```env
VITE_USE_MOCK_JSON=false
VITE_API_BASE_URL=http://localhost:3002/api
```

Puis `npm run dev` dans `gie_platform` (voir [`gie_platform/README.md`](../gie_platform/README.md)).
