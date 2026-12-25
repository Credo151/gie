# Déploiement en production

Guide pour déployer GIE (API + frontend) pour de vrais clients. Deux méthodes :

| Méthode | Principe | Quand la choisir |
|---|---|---|
| **A. Docker Compose** (recommandée) | Une image unique sert le front **et** l'API sur le même port, avec PostgreSQL | Serveur dédié ou VPS, déploiement simple et reproductible |
| **B. Nginx + PM2** | API Node gérée par PM2, front statique servi par Nginx, domaines séparés | Infrastructure existante sans Docker |

> La démo commerciale Vercel suit un autre guide : [`DEPLOY_DEMO.md`](./DEPLOY_DEMO.md).

---

## 0. Prérequis communs

- Serveur Linux (Ubuntu 22.04+ recommandé), accès Internet sortant (taux de change, e-mails, Quitus).
- Nom(s) de domaine et HTTPS obligatoire (le cookie de session est `Secure` en production).
- PostgreSQL recommandé (fourni par Docker Compose, ou service managé type Neon).
- Secrets générés avec `openssl rand -hex 32` : `JWT_SECRET`, et selon les intégrations
  `QUITUS_INGEST_SECRET`, `KPPAY_WEBHOOK_SECRET`.

### Fichier `.env` de l'API (production)

```env
NODE_ENV=production
PORT=3002
JWT_SECRET=<openssl rand -hex 32>
JWT_EXPIRES_IN=8h
CORS_ORIGIN=https://app.exemple.com
APP_PUBLIC_URL=https://app.exemple.com
DATABASE_URL=postgres://utilisateur:motdepasse@hote:5432/gie?sslmode=require

# E-mails (invitations, mots de passe, liens de paiement, relances)
MAIL_PROVIDER=resend
RESEND_API_KEY=re_xxx
MAIL_FROM=GIE <noreply@exemple.com>

# Intégrations (si utilisées)
# QUITUS_API_URL=https://...
# QUITUS_EMAIL=...
# QUITUS_PASSWORD=...
# QUITUS_INGEST_SECRET=...
# KPPAY_WEBHOOK_SECRET=...
```

Avec `NODE_ENV=production`, l'API :

- refuse de démarrer si `JWT_SECRET` est absent ou fait moins de 32 caractères ;
- désactive Swagger (`/api/docs`), la connexion sans mot de passe et la route `/api/demo/reset` ;
- n'inclut jamais le jeton dans la réponse de connexion (cookie HttpOnly uniquement) ;
- active les limites de débit (3 échecs de connexion par IP + e-mail / 15 min, 2 000 requêtes / min / IP) ;
- masque le détail des erreurs 5xx (message générique + `errorId`, détail dans les logs) ;
- bloque toutes les commandes de seed destructives.

Toutes les variables sont commentées dans `gie_api/.env.example`.

---

## A. Déploiement Docker Compose

Fichiers à la racine du dépôt : `Dockerfile`, `docker-compose.yml`, `gie_api/server.prod.js`.

- Le `Dockerfile` construit le front avec `VITE_API_BASE_URL=/api` puis installe l'API
  (Node 22). `server.prod.js` sert `gie_platform/dist` et l'API `/api` **sur le même port 3002**.
- `docker-compose.yml` lance PostgreSQL 16 (volume `pgdata`) et l'application, avec contrôles de
  santé. Le port n'est exposé que sur `127.0.0.1:3002` : placez un proxy HTTPS devant.

### Mise en route

```bash
git clone <dépôt> /opt/gie && cd /opt/gie
cp gie_api/.env.example .env      # puis compléter (voir ci-dessus) — DATABASE_URL est fourni par compose
export POSTGRES_PASSWORD="<mot-de-passe-fort>"
docker compose up -d --build
docker compose logs -f app        # migrations appliquées au démarrage
```

Le fichier d'environnement peut être changé avec `GIE_ENV_FILE=/chemin/.env`.
Ici front et API partagent le domaine : `CORS_ORIGIN` et `APP_PUBLIC_URL` valent tous deux
`https://app.exemple.com`.

### Proxy HTTPS (Nginx)

```nginx
server {
  server_name app.exemple.com;
  client_max_body_size 40m;          # fichiers envoyés en base64 dans le JSON

  location / {
    proxy_pass http://127.0.0.1:3002;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
  }
}
```

```bash
sudo certbot --nginx -d app.exemple.com
sudo nginx -t && sudo systemctl reload nginx
```

### Premier super-admin (base vierge uniquement)

```bash
docker compose exec -e SUPER_ADMIN_PASSWORD="<mot-de-passe-fort>" app npm run create-super-admin
```

### Mise à jour

```bash
cd /opt/gie && git pull && docker compose up -d --build
```

---

## B. Déploiement Nginx + PM2

Domaines exemples : front `https://app.exemple.com`, API `https://api.exemple.com`.
Prérequis : Node.js 20+, Nginx + Certbot, `npm i -g pm2`.

### 1. API (`gie_api`)

```bash
cd /opt/gie/gie_api
npm install --omit=dev
cp .env.example .env        # compléter (voir §0)
pm2 start src/index.js --name gie-api
pm2 save && pm2 startup
```

Logs : `pm2 logs gie-api` (rechercher l'`errorId` d'une erreur signalée par un utilisateur).

Session : le navigateur reçoit le cookie **HttpOnly + Secure** `gie_session`. Conditions :

- HTTPS sur l'API ;
- front et API sur le **même site** (`app.exemple.com` + `api.exemple.com`) ;
- `CORS_ORIGIN` = URL exacte du front.

Si front et API sont sur des sites différents, il faut `COOKIE_SAMESITE=none` (HTTPS imposé) ; la
méthode A évite ce cas.

### 2. Frontend (`gie_platform`)

`.env` **au moment du build** :

```env
VITE_USE_MOCK_JSON=false
VITE_API_BASE_URL=https://api.exemple.com/api
```

Sans `VITE_API_BASE_URL`, le build de production refuse de démarrer.

```bash
cd /opt/gie/gie_platform
npm install
npm run build              # → dist/
```

### 3. Nginx

API :

```nginx
server {
  server_name api.exemple.com;
  client_max_body_size 40m;

  location / {
    proxy_pass http://127.0.0.1:3002;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
  }
}
```

Front (SPA) :

```nginx
server {
  server_name app.exemple.com;
  root /opt/gie/gie_platform/dist;
  index index.html;

  location / {
    try_files $uri $uri/ /index.html;
  }

  location ~* \.(js|css|png|jpg|svg|ico|woff2)$ {
    expires 7d;
    add_header Cache-Control "public";
  }
}
```

```bash
sudo certbot --nginx -d app.exemple.com -d api.exemple.com
sudo nginx -t && sudo systemctl reload nginx
```

### 4. Mise à jour

```bash
cd /opt/gie/gie_api && git pull && npm install --omit=dev && pm2 restart gie-api
cd /opt/gie/gie_platform && git pull && npm install && npm run build
```

---

## Initialisation de la base

- **Base existante** : ne lancer **aucune** commande d'initialisation. Au démarrage, l'API applique
  uniquement les nouvelles migrations SQL, sans toucher aux données.
- **Base vierge** : créer le premier super-admin (rien n'est supprimé, aucune donnée de démo) :

```bash
SUPER_ADMIN_PASSWORD="<mot-de-passe-fort>" npm run create-super-admin
# crée admin.gie@k-polygone.fr uniquement si aucun super_admin n'existe
```

> Ne jamais lancer `npm run seed`, `seed:demo`, `demo:reset` ni `demo:prepare` en production
> (bloqués par garde-fou dès que `NODE_ENV=production`).

Migration d'une ancienne base SQLite : `DATABASE_URL=... npm run db:copy-to-pg`.

---

## Configuration métier après installation

1. Se connecter sur `/login` avec `admin.gie@k-polygone.fr` → changer le mot de passe (imposé).
   Tout compte créé ensuite devra définir son mot de passe (lien e-mail) ou le changer à la 1re connexion.
2. **Paramètres plateforme** : nom, e-mail de support, inscriptions ouvertes ou non, politique de mots de passe.
3. **Modules → modules par défaut** des nouvelles entreprises. Disponibles : `rh`, `crm`,
   `factures`, `produits`, `projets`, `administrations`, `statistiques` (écran à venir),
   `finances` (offre GIE + Quitus uniquement).
4. **Offres & tarifs** : publier les offres de la page publique `/tarifs`.
5. **Entreprises → Nouvelle entreprise** (ou validation d'une demande d'inscription) : choisir les
   modules, l'offre Quitus, le quota d'employés. L'administrateur reçoit son e-mail d'accès.
6. Pour un déploiement **RH uniquement** : ne cocher que `rh`. L'admin entreprise arrive alors sur
   `/admin/rh/tableau-de-bord`, la barre latérale masque les autres modules et leurs URL sont redirigées ;
   l'API refuse aussi ces modules (`403 Module non activé`).

---

## Vérifications

| Test | Attendu |
|---|---|
| `GET https://<domaine-api>/api/health` | `{"status":"ok"}` |
| `GET https://<domaine-api>/api/docs` | `404` (Swagger désactivé en production) |
| Connexion super-admin | `/super-admin/dashboard` |
| Connexion admin entreprise | `/admin/dashboard` (ou `/admin/rh/tableau-de-bord` si RH seul) |
| Connexion employé | `/mon-espace` |
| DevTools → Network | Appels vers `/api` (ou `api.exemple.com`), jamais vers `/data/*.json` ; cookie `gie_session` HttpOnly + Secure |
| Créer un employé, valider un congé, générer la paie | Données persistées après redémarrage |

Les tests automatisés (`npm test` dans `gie_api`) créent et modifient des données : lancez-les sur
un environnement de recette chargé avec `demo:reset`, **jamais** sur la production.

---

## Sauvegardes

PostgreSQL (Docker Compose) :

```bash
docker compose exec -T db pg_dump -U gie gie | gzip > /backup/gie-$(date +%F).sql.gz
```

PostgreSQL managé : `pg_dump "$DATABASE_URL" | gzip > /backup/gie-$(date +%F).sql.gz`
(ou les sauvegardes automatiques de l'hébergeur).

SQLite (si utilisé) : arrêter l'API ou utiliser `sqlite3 gie.sqlite ".backup /backup/gie-$(date +%F).sqlite"`.

Conserver aussi le `.env` (hors Git) et les certificats. Tester régulièrement une restauration.

---

## Intégrations optionnelles

| Intégration | Variables | Documentation |
|---|---|---|
| Quitus (comptabilité, offre GIE + Quitus) | `QUITUS_API_URL`, `QUITUS_EMAIL`, `QUITUS_PASSWORD`, `QUITUS_INGEST_SECRET` | `gie_api/docs/QUITUS_SYNC_MERES_FILIALES.md` |
| Paiement en ligne KPPAY | `KPPAY_WEBHOOK_SECRET` + configuration dans Paramètres plateforme | `gie_api/docs/API_INTEGRATION.md` §12.1 |
| Applications tierces | Compte de service + `CORS_ORIGIN` si navigateur | `gie_api/docs/API_INTEGRATION.md` §13 |

---

## Ce qui reste hors périmètre

- Écrans « Bientôt disponible » : Statistiques, Formations, Fournisseurs, Étiquettes, Rendement,
  Configurations produits, certaines sous-pages Impôts et états comptables.
- Bons de commande : interface sans enregistrement en base.
- Mode `VITE_USE_MOCK_JSON=true` : jamais en production.
