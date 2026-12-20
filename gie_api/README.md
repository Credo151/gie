# GIE API

Backend REST pour la plateforme GIE (module RH — phase 2).

## Prérequis

- Node.js 20+

## Installation

```bash
cd gie_api
npm install
cp .env.example .env
npm run dev
```

### Données initiales (local vs production)

**En développement local (SQLite, `DATABASE_URL` absent)** :

```bash
rm -f data/gie.sqlite data/gie.sqlite-wal data/gie.sqlite-shm
npm run demo:reset    # seed + paie / CA fictifs (préféré pour le dev / démo)
# ou : npm run seed:demo && npm run demo:prepare
npm run dev
```

**En production (base vierge uniquement — non destructif)** :

```bash
SUPER_ADMIN_PASSWORD="<mot-de-passe-fort>" npm run create-super-admin
```

> Garde-fous actifs : `seed`, `seed:demo`, `demo:reset`, `demo:prepare` et `purge-pg` refusent de s'exécuter si `NODE_ENV=production`, ou si `DATABASE_URL` est défini sans `ALLOW_DESTRUCTIVE_SEED=yes`. La route `/api/demo/reset` n'est jamais montée en production.

Déploiement Vercel démo (reseed Postgres après push) : `gie_platform/src/docs/DEPLOY_DEMO.md`.

L'API écoute sur `http://localhost:3002`.

### Pont Quitus (ingest)

- `POST /api/internal/quitus/applications` — crée une demande GIE après approbation Quitus+GIE (`X-Gie-Quitus-Ingest-Secret`).
- `POST /api/internal/quitus/companies/archive` — soft-delete miroir quand une société est suspendue/supprimée sur Quitus.
- Secret : `QUITUS_INGEST_SECRET` (identique à `GIE_INGEST_SECRET` côté Quitus).

Documentation interactive (Swagger) : [http://localhost:3002/api/docs](http://localhost:3002/api/docs)

La spec est générée au démarrage par `swagger-jsdoc` à partir des commentaires `@openapi` au-dessus des routes.

## Comptes (un seul `npm run seed`)

- **Super-admin** (`/login`) : `admin.gie@k-polygone.fr` (mot de passe via `SEED_SUPER_ADMIN_PASSWORD` dans `.env`)
- **Admin entreprise** (`/connexxionn`) : `admin` / `admin123`
- **Employé** (`/connexxionn`) : `employe` / `employe123`

`npm run seed:minimal` est un alias de `npm run seed` (rétrocompatibilité).

## Frontend

Dans `gie_platform/.env` :

```env
VITE_USE_MOCK_JSON=false
VITE_API_BASE_URL=http://localhost:3002/api
```

Puis `npm run dev` dans `gie_platform`.

Pour un **déploiement production RH-only** (Nginx, PM2, seed minimal, modules désactivés) : voir `gie_platform/src/docs/DEPLOY_RH.md`.

## Tests de branchement (3 portails)

API déjà lancée, puis :

```bash
npm test
```

Vérifie login + routes d'accueil Super-admin, RH et Employé (même contrat que le frontend).
