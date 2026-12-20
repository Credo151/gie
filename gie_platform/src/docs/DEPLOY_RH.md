# Déploiement RH-only — checklist Nginx + PM2

Guide pour déployer **Auth + Admin plateforme + RH + portail employé**, sans mock et sans activer les modules incomplets (CRM, factures, etc.).

---

## 0. Prérequis

- Serveur Linux (Ubuntu 22.04+ recommandé)
- Node.js **20+**
- Domaines (ex.) :
  - Front : `https://app.exemple.com`
  - API : `https://api.exemple.com`
- Nginx + Certbot (HTTPS)
- PM2 : `npm i -g pm2`

---

## 1. Backend (`gie_api`)

```bash
cd /opt/gie/gie_api   # ou votre chemin
npm install --omit=dev
cp .env.example .env
```

### `.env` API (prod)

```env
PORT=3002
NODE_ENV=production
JWT_SECRET=<générer: openssl rand -hex 32>
CORS_ORIGIN=https://app.exemple.com
APP_PUBLIC_URL=https://app.exemple.com
# PostgreSQL Neon (recommandé en production) :
DATABASE_URL=postgres://utilisateur:motdepasse@ep-xxxx.neon.tech/neondb?sslmode=require
# Ou SQLite local sur le VPS si pas de PostgreSQL :
# DATABASE_PATH=./data/gie.sqlite
```

Session : le navigateur reçoit un cookie **HttpOnly + Secure** `gie_session` (illisible en JavaScript). Conditions :

- HTTPS obligatoire sur l'API (sinon le cookie Secure n'est pas enregistré) ;
- front et API sur le **même site** (`app.exemple.com` + `api.exemple.com`) ;
- `CORS_ORIGIN` = URL exacte du front.

En production, les erreurs 500 renvoient un message générique avec un `errorId` ; le détail est dans `pm2 logs gie-api` (rechercher cet `errorId`).

Taux de change des factures (devise de l'entreprise → devise du client, si elles diffèrent) : `GET /api/exchange-rates` interroge `open.er-api.com` (cache 60 min). Le serveur doit avoir un accès Internet sortant ; sinon les factures utilisent les derniers taux connus ou la parité fixe XOF/XAF (655,957).

### Initialisation de la base de production (non destructive)

- **Base existante (ex. Neon `GIE` déjà peuplée)** : **ne lancer aucune commande d'initialisation**. Au démarrage (`pm2 start`), `initDb()` applique uniquement les éventuelles nouvelles migrations SQL sans toucher aux données.
- **Base totalement vierge** : créer uniquement le premier compte super-admin (aucune suppression, aucun jeu de démo injecté) :

```bash
SUPER_ADMIN_PASSWORD="<mot-de-passe-fort>" npm run create-super-admin
# → crée admin.gie@k-polygone.fr uniquement si aucun super_admin n'existe encore
```

> **Attention** : ne jamais lancer `npm run seed`, `npm run seed:demo` ni `npm run demo:reset` sur un serveur de production (ces commandes sont d'ailleurs bloquées par garde-fou dès que `NODE_ENV=production`).

### PM2

```bash
pm2 start src/index.js --name gie-api
pm2 save
pm2 startup
```

Logs : `pm2 logs gie-api`

---

## 2. Frontend (`gie_platform`)

### `.env` **au moment du build** (obligatoire)

```env
VITE_USE_MOCK_JSON=false
VITE_API_BASE_URL=https://api.exemple.com/api
```

Sans `VITE_API_BASE_URL`, le front retombe en mock JSON / localStorage.

```bash
cd /opt/gie/gie_platform
npm install
npm run build
# → dossier dist/
```

Servir `dist/` via Nginx (pas besoin de PM2 pour le front).

---

## 3. Nginx

### API (`api.exemple.com`)

```nginx
server {
  server_name api.exemple.com;

  # Documents RH : 5 fichiers de 5 Mo max, encodés en base64 dans le JSON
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

### Front (`app.exemple.com`) — SPA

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

HTTPS :

```bash
sudo certbot --nginx -d app.exemple.com -d api.exemple.com
sudo nginx -t && sudo systemctl reload nginx
```

---

## 4. Configuration métier RH-only

1. Connexion `admin.gie@k-polygone.fr` → changer le mot de passe (menu du compte → « Changer mon mot de passe »).
   Tout compte créé ensuite (admin entreprise, RH, employé, utilisateur GIE) devra choisir son mot de passe à la 1re connexion.
2. **Paramètres plateforme** : modules par défaut = **`["rh"]`** uniquement.
3. **Entreprises → Nouvelle entreprise** : cocher **uniquement RH**.
4. Créer le compte admin / RH de l’entreprise.
5. Login admin entreprise → doit arriver sur **`/rh/tableau-de-bord`**.
6. Sidebar : pas de CRM / factures / produits / projets.
7. URL directe `/crm` ou `/gestion-factures` → **redirigée** (module bloqué).

---

## 5. Vérifications

| Test | Attendu |
|------|---------|
| `GET https://api.exemple.com/api/health` | OK |
| Login super-admin | `/admin` |
| Login admin entreprise (RH only) | `/rh/tableau-de-bord` |
| Login employé | `/mon-espace` |
| Créer employé / congé / bulletin | Données dans SQLite |
| Ouvrir DevTools → Network | Appels vers `api.exemple.com`, pas `public/data` |
| localStorage navigateur démo | Vider si tests mock précédents |

Sur la machine API :

```bash
cd gie_api && npm test
```

---

## 6. Sauvegardes

```bash
# Exemple quotidien
cp /opt/gie/gie_api/data/gie.sqlite /backup/gie.sqlite.$(date +%F)
```

Conserver aussi `.env` (hors git) et les certificats.

---

## 7. Mise à jour

```bash
# API
cd /opt/gie/gie_api && git pull && npm install --omit=dev && pm2 restart gie-api

# Front (rebuild avec le même .env API)
cd /opt/gie/gie_platform && git pull && npm install && npm run build
# Nginx sert déjà dist/ — pas de restart sauf cache
```

---

## 8. Ce qui reste volontairement hors prod

- CRM, Factures, Produits, Projets, Finances, Stats  
- Connecteurs DGI / banque / KPPAY réel  
- Mode `VITE_USE_MOCK_JSON=true`

Les activer plus tard **entreprise par entreprise** via Admin → modules, une fois l’API et les écrans prêts.
