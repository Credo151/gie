# Déploiement démo Vercel (`gie-demo`)

Le push Git déploie le **code** (front + API serverless).  
Il **ne recharge pas** les données PostgreSQL. Après un commit qui ajoute
des seeds (CRM, projets, paie…), il faut un **`demo:reset`**.

## Architecture

| Élément | Rôle |
|---------|------|
| `vercel.json` | Build front (`VITE_DEMO_MODE=true`), rewrite `/api` → `api/index.js` |
| `DATABASE_URL` | Postgres Vercel (obligatoire — disque éphémère) |
| Migrations | Auto au cold start de l’API (`migratePg`) |
| Seed JSON | `gie_platform/public/data/*.json` (employés, clients, **projets**, …) |
| `npm run demo:reset` | `seed` + `demo:prepare` (paie + CA fictifs) |

## Variables d’environnement (Vercel)

À définir sur le projet (Production + Preview si besoin) :

| Variable | Obligatoire | Notes |
|----------|-------------|--------|
| `DATABASE_URL` | oui | Postgres (SSL souvent `?sslmode=require`) |
| `JWT_SECRET` | oui | ≥ 32 caractères |
| `SEED_SUPER_ADMIN_PASSWORD` | pour seed CLI | Création / reset `admin.gie@…` |
| `DEMO_RESET_SECRET` | pour reseed HTTP | `openssl rand -hex 32` — **démo uniquement** |
| `COOKIE_SECURE` | recommandé | `true` |
| `CORS_ORIGIN` / `APP_PUBLIC_URL` | si besoin | URL exacte du front |

`DEMO_RESET_SECRET` active `POST /api/demo/reset`. Sans cette variable, la route répond **404**.

## Après chaque push qui change les données démo

### Option A — HTTP (recommandé)

1. Déployer (`git push` → Vercel build OK).
2. Reseed :

```bash
export DEMO_RESET_SECRET="…"   # même valeur que sur Vercel
export DEMO_URL="https://gie-demo.vercel.app"
./scripts/demo-reset-vercel.sh --http
```

Équivalent curl :

```bash
curl -X POST "$DEMO_URL/api/demo/reset" \
  -H "Authorization: Bearer $DEMO_RESET_SECRET"
```

Réponse attendue : `status: ok` + compteurs (`projets`, `clients`, …).

### Option B — CLI contre Postgres

```bash
# depuis la racine du monorepo gie/
vercel env pull gie_api/.env.vercel --environment=production
set -a && source gie_api/.env.vercel && set +a
# SEED_SUPER_ADMIN_PASSWORD doit être présent (ou déjà un super-admin en base)
cd gie_api && npm run demo:reset
```

Ou : `./scripts/demo-reset-vercel.sh --cli` avec `DATABASE_URL` déjà exporté.

## Local (SQLite)

```bash
cd gie_api
rm -f data/gie.sqlite data/gie.sqlite-wal data/gie.sqlite-shm   # optionnel
npm run demo:reset
npm run dev
```

## Checklist « avant une démo »

- [ ] Dernier push déployé (Vercel Ready)
- [ ] `demo:reset` exécuté (HTTP ou CLI) **après** le déploiement
- [ ] `/gestion-projets` : liste non vide (ex. Adoddle)
- [ ] CRM clients + paie bulletins OK
- [ ] `/connexxionn` : `admin` / `admin123` et `employe` / `employe123`

Scénario orateur : [`DEMO_SCENARIO.md`](./DEMO_SCENARIO.md).

## Ce que le push ne fait **pas**

- Remplir `projects` / `project_tasks`
- Régénérer les bulletins de paie
- Synchroniser le SQLite local vers Postgres

Sans reseed, l’UI Projets peut afficher « Aucun projet » alors que le code est à jour.

## Sécurité

- `DEMO_RESET_SECRET` = secret long, rotation possible, **jamais** committer.
- Ne pas définir `DEMO_RESET_SECRET` sur un environnement de vraie production client.
- `demo:reset` **écrase** les données de l’entreprise démo (`company_id = 1`).
