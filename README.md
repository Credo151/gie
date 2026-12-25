# GIE Platform — Gestion Intégrée des Entreprises

Plateforme SaaS multi-entreprises : administration plateforme, back-office entreprise (RH, CRM,
facturation, produits, projets, administration), portail collaborateur et comptabilité via Quitus.

## Contenu du dépôt

| Dossier / fichier | Rôle |
|---|---|
| [`gie_platform/`](./gie_platform/README.md) | Frontend React 19 + Vite 7 |
| [`gie_api/`](./gie_api/README.md) | API REST Express 5 (SQLite en local, PostgreSQL en production) |
| `Dockerfile`, `docker-compose.yml` | Production conteneurisée : front + API sur le port 3002, PostgreSQL 16 |
| `vercel.json`, `api/index.js` | Démo Vercel : front + API serverless sur le même domaine |
| `scripts/demo-reset-vercel.sh` | Réinitialisation des données de la démo Vercel |
| `.github/workflows/mirror-gitlab.yml` | Miroir automatique vers GitLab |

## Démarrage rapide

```bash
# API
cd gie_api && npm install && cp .env.example .env   # renseigner SEED_SUPER_ADMIN_PASSWORD
npm run demo:reset && npm run dev                    # http://localhost:3002

# Frontend (autre terminal)
cd gie_platform && npm install && cp .env.example .env   # VITE_API_BASE_URL=http://localhost:3002/api
npm run dev                                              # http://localhost:5173
```

Comptes de démonstration : `admin@gie-platform.com` / `admin123` (admin entreprise),
`jeanne@gmail.com` / `employe123` (employé), `admin.gie@k-polygone.fr` / `SEED_SUPER_ADMIN_PASSWORD`
(super-admin).

## Documentation

| Document | Contenu |
|---|---|
| [`gie_api/docs/API_INTEGRATION.md`](./gie_api/docs/API_INTEGRATION.md) | Référence complète de l'API et guide d'intégration |
| [`gie_api/docs/QUITUS_SYNC_MERES_FILIALES.md`](./gie_api/docs/QUITUS_SYNC_MERES_FILIALES.md) | Contrat d'intégration GIE ↔ Quitus |
| [`gie_platform/src/docs/FICHE_PROJET.md`](./gie_platform/src/docs/FICHE_PROJET.md) | Fiche projet (produit, architecture, état d'avancement) |
| [`gie_platform/src/docs/API_BACKEND.md`](./gie_platform/src/docs/API_BACKEND.md) | Contrat front ↔ API |
| [`gie_platform/src/docs/DATA_SOURCES.md`](./gie_platform/src/docs/DATA_SOURCES.md) | Modes de données (API / mock) |
| [`gie_platform/src/docs/DEPLOY_RH.md`](./gie_platform/src/docs/DEPLOY_RH.md) | Déploiement en production (Docker ou Nginx + PM2) |
| [`gie_platform/src/docs/DEPLOY_DEMO.md`](./gie_platform/src/docs/DEPLOY_DEMO.md) | Démo Vercel |
| [`gie_platform/src/docs/DEMO_SCENARIO.md`](./gie_platform/src/docs/DEMO_SCENARIO.md) | Scénario de démonstration commerciale |
