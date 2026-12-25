# Déploiement de la démo Vercel (`gie-demo`)

Le push Git déploie le **code** (front + API serverless sur le même domaine).
Il **ne recharge pas** les données PostgreSQL : après un commit qui modifie les données de démo
(seed CRM, projets, paie…), il faut lancer un **`demo:reset`**.

> Ce guide concerne uniquement la démo commerciale. Pour un environnement client réel, voir
> [`DEPLOY_RH.md`](./DEPLOY_RH.md).

## Architecture

| Élément | Rôle |
|---|---|
| `vercel.json` (racine du dépôt) | Installe front + API, build du front avec `VITE_API_BASE_URL=/api` et `VITE_DEMO_MODE=true`, région `cdg1` |
| Réécritures | `/api/*` → fonction `api/index.js` (Express de `gie_api`, durée max 300 s) ; le reste → `index.html` |
| `api/index.js` | Démarre l'API ; refuse de démarrer sans `DATABASE_URL` |
| `DATABASE_URL` | PostgreSQL Vercel / Neon (obligatoire : le disque est éphémère) |
| Migrations | Appliquées automatiquement au démarrage à froid de l'API |
| Jeu de données | `gie_platform/public/data/*.json` (employés, clients, projets…), embarqué dans la fonction |
| `npm run demo:reset` | `seed` + `demo:prepare` (paie et chiffre d'affaires fictifs) |

Front et API partagent le domaine : le cookie de session `gie_session` fonctionne en `SameSite=lax`.

## Variables d'environnement (projet Vercel)

| Variable | Obligatoire | Notes |
|---|---|---|
| `DATABASE_URL` | oui | PostgreSQL (`?sslmode=require` selon l'hébergeur) |
| `JWT_SECRET` | oui | ≥ 32 caractères (`openssl rand -hex 32`) |
| `CORS_ORIGIN` / `APP_PUBLIC_URL` | recommandé | URL exacte de la démo (liens dans les e-mails) |
| `COOKIE_SECURE` | recommandé | `true` |
| `SEED_SUPER_ADMIN_PASSWORD` | pour le seed | Création du super-admin `admin.gie@k-polygone.fr` |
| `DEMO_RESET_SECRET` | pour le reseed HTTP | `openssl rand -hex 32` — **démo uniquement** |
| `MAIL_PROVIDER`, `RESEND_API_KEY`, `MAIL_FROM` | optionnel | Sinon les mots de passe temporaires s'affichent à l'écran |

## Après chaque push qui change les données de démo

### Option A — CLI contre PostgreSQL (recommandée)

```bash
# depuis la racine du dépôt gie/
vercel env pull gie_api/.env.vercel --environment=production
set -a && source gie_api/.env.vercel && set +a
# Vérifier que DATABASE_URL pointe bien vers la base gie-demo, jamais vers une production client
ALLOW_DESTRUCTIVE_SEED=yes ./scripts/demo-reset-vercel.sh --cli
```

Le script force `NODE_ENV=development` et exige `ALLOW_DESTRUCTIVE_SEED=yes` : sans cette variable,
il refuse de s'exécuter. `SEED_SUPER_ADMIN_PASSWORD` doit être présent (ou un super-admin déjà en base).

### Option B — HTTP

```bash
export DEMO_RESET_SECRET="…"            # même valeur que sur Vercel
export DEMO_URL="https://gie-demo.vercel.app"
./scripts/demo-reset-vercel.sh --http
```

Équivalent cURL (l'en-tête `X-Demo-Reset-Secret` est aussi accepté) :

```bash
curl -X POST "$DEMO_URL/api/demo/reset" -H "Authorization: Bearer $DEMO_RESET_SECRET"
```

Réponse attendue : `status: ok` et des compteurs (`projets`, `clients`, …).

> ⚠️ La route `/api/demo/reset` n'est montée que si `NODE_ENV` **n'est pas** `production`, et
> seulement si `DEMO_RESET_SECRET` est défini. Vercel exécute les fonctions avec
> `NODE_ENV=production` par défaut : si la route répond `404`, utilisez l'option A. Ne passez pas la
> démo en `NODE_ENV=development` pour contourner ce point (vous perdriez les garde-fous :
> limites de débit, masquage des erreurs, Swagger désactivé).

## Local (SQLite)

```bash
cd gie_api
rm -f data/gie.sqlite data/gie.sqlite-wal data/gie.sqlite-shm   # optionnel
npm run demo:reset
npm run dev
```

## Checklist « avant une démo »

- [ ] Dernier push déployé (Vercel « Ready »).
- [ ] `demo:reset` exécuté **après** le déploiement.
- [ ] `/admin/gestion-projets` : liste non vide (ex. Adoddle).
- [ ] CRM clients, factures et bulletins de paie visibles.
- [ ] `/connexxionn` : `admin@gie-platform.com` / `admin123` et `jeanne@gmail.com` / `employe123`.

Scénario orateur : [`DEMO_SCENARIO.md`](./DEMO_SCENARIO.md).

## Ce que le push ne fait **pas**

- Remplir les projets, clients, factures de démo.
- Régénérer les bulletins de paie.
- Synchroniser le SQLite local vers PostgreSQL (utiliser `npm run db:copy-to-pg` si besoin).

Sans reseed, l'interface peut afficher « Aucun projet » alors que le code est à jour.

## Sécurité

- `DEMO_RESET_SECRET` : secret long, jamais committé, rotation possible.
- Ne jamais définir `DEMO_RESET_SECRET` ni lancer `demo:reset` sur un environnement client réel.
- `demo:reset` **écrase** les données de l'entreprise de démonstration (`company_id = 1`).
