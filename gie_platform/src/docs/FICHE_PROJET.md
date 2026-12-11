# Fiche projet GIE Platform

Document de référence — stack front → API → données.  
Repos : `gie/` · Date de synthèse : septembre 2026

---

## 1. Identité du projet

| Élément | Détail |
|--------|--------|
| **Nom** | GIE Platform |
| **Objet** | Plateforme SaaS multi-entreprises de Gestion Intégrée des Entreprises : administration plateforme, back-office entreprise (RH + modules métier), portail collaborateur |
| **Modèle** | Multi-tenant (une entreprise = un `company_id`) + groupes holding / filiales |
| **Repos** | `/Users/…/gie/` |

### Dépôts

| Dépôt | Rôle | Stack |
|-------|------|--------|
| **`gie_platform`** | Frontend SPA | React 19, Vite 7, React Router 7, Tailwind 4, Radix/shadcn |
| **`gie_api`** | Backend REST | Node 20+, Express 5, better-sqlite3, JWT, bcrypt, Swagger |

---

## 2. Vision produit

GIE Platform centralise la gestion opérationnelle des entreprises clientes :

1. **Portail Administration GIE** (`/admin`) — staff plateforme : entreprises, modules, comptes, finances, journal, paramètres.
2. **Back-office entreprise** (`/dashboard`, `/rh`, CRM, factures, produits, projets…) — admin / RH d’une société.
3. **Portail collaborateur** (`/mon-espace`) — employé : profil, congés, bulletins, formations.

Le **module RH** est le cœur fonctionnel branché API (phase actuelle). CRM, facturation, produits et projets existent surtout côté UI ; les tags Swagger les marquent « À venir » côté backend.

---

## 3. Architecture globale

```
┌─────────────────────┐         JWT Bearer          ┌─────────────────────┐
│   gie_platform      │ ──────────────────────────► │      gie_api         │
│   Vite :5173        │   VITE_API_BASE_URL         │   Express :3002      │
│                     │   = …/api                   │                     │
│  services/*         │ ◄────────────────────────── │  /api/*              │
│  (mock JSON ou API) │         JSON                │  SQLite (gie.sqlite) │
└─────────────────────┘                             └─────────────────────┘
         │                                                    │
         │ VITE_USE_MOCK_JSON=true                            │
         ▼                                                    ▼
   public/data/*.json                              data/gie.sqlite
```

### Modes de données (frontend)

Contrôle dans `src/services/dataConfig.js` :

| Condition | Comportement |
|-----------|--------------|
| `VITE_USE_MOCK_JSON=true` **ou** pas de `VITE_API_BASE_URL` | Charge `public/data/*.json` + `localStorage` (CRUD local) |
| `VITE_USE_MOCK_JSON=false` + `VITE_API_BASE_URL` | Appels REST authentifiés vers `gie_api` |

Fichier type `.env` (frontend) :

```env
VITE_USE_MOCK_JSON=false
VITE_API_BASE_URL=http://localhost:3002/api
```

---

## 4. Stack technique détaillée

### Frontend (`gie_platform`)

| Couche | Choix |
|--------|--------|
| UI | React 19 + JSX |
| Build | Vite 7 |
| Routing | React Router 7 (layouts + nested routes) |
| Styles | CSS modules/global historiques + Tailwind 4 + tokens shadcn |
| PDF | jsPDF (bulletins, factures…) |
| Auth client | `localStorage` : `authToken`, `user` |
| Couche données | `src/services/*` (un service par domaine) |

**Layouts**

| Layout | Routes | Public |
|--------|--------|--------|
| (aucun) | `/login` | Connexion |
| `AdminLayout` | `/admin/*` | Staff plateforme |
| `MainLayout` | `/dashboard`, `/rh`, `/crm`, … | Staff entreprise |
| `EmployeeLayout` | `/mon-espace/*` | Employé |

### Backend (`gie_api`)

| Couche | Choix |
|--------|--------|
| HTTP | Express 5 |
| BDD | SQLite (`better-sqlite3`), fichier `data/gie.sqlite` |
| Auth | JWT (`jsonwebtoken`) + bcrypt |
| CORS | Origine frontend (`CORS_ORIGIN`, défaut `http://localhost:5173`) |
| Docs | Swagger UI `/api/docs` (openapi généré via `swagger-jsdoc`) |
| Email | Nodemailer (optionnel ; sinon logs console) |

Variables d’environnement API (`.env.example`) :

```env
PORT=3002
JWT_SECRET=change-me-in-production
CORS_ORIGIN=http://localhost:5173
APP_PUBLIC_URL=http://localhost:5173
DATABASE_PATH=./data/gie.sqlite
SMTP_*  # optionnel
```

---

## 5. Les trois portails

### 5.1 Super-admin / staff GIE — `/admin`

**Rôles** : `super_admin`, `gie_finance`, `gie_support`, `gie_ops`

| Section | Capacités |
|---------|-----------|
| Tableau de bord | Vue consolidée plateforme |
| Entreprises | CRUD, statut, modules par entreprise, soft-delete |
| Comptes | Comptes admin / RH des entreprises |
| Modules | Catalogue + modules par défaut à la création |
| Finances | Vue finances plateforme |
| Utilisateurs GIE | Staff interne + permissions granulaires (read/write/none) |
| Journal | Activité plateforme |
| Paramètres | Nom plateforme, email support, modules défaut |

**Redirection post-login** : `/admin`

### 5.2 Back-office entreprise — `/rh`, `/dashboard`, …

**Rôles** : `company_admin`, `rh_manager`, legacy `admin`

Modules activables par entreprise (`company_modules`) :

| Clé API | UI frontend | Backend REST |
|---------|-------------|--------------|
| `rh` | Ressources Humaines | **Oui** (complet) |
| `crm` | CRM clients / tickets | Non (UI / mock) |
| `factures` | Facturation | Non (UI / mock) |
| `produits` | Stocks / entrepôts | Non (UI / mock) |
| `projets` | Gestion projets | Non (UI / mock) |

**Sous-domaines RH branchés API**

- Employés (création compte + email identifiants)
- Départements (hiérarchie)
- Congés (création + validation statut)
- Paie / bulletins (génération manuelle & auto)
- Présences
- Recrutement (offres)
- Performances (évaluations)
- Documents RH (dossiers / fichiers)
- Vue groupe (holding / filiales)
- Paramètres entreprise (profil, matricules, paie auto)

**Redirection post-login** : `/rh/tableau-de-bord`

### 5.3 Portail employé — `/mon-espace`

**Rôle** : `employee` (lié à `employeeId` + `companyId`)

| Route | API |
|-------|-----|
| Accueil / profil | `GET /api/employee/me` |
| Congés | `GET/POST/DELETE /api/employee/conges` |
| Bulletins | `GET /api/employee/bulletins` |
| Formations | UI (API « à venir ») |

**Redirection post-login** : `/mon-espace`

---

## 6. Modèle multi-entreprises & groupes

### Types d’entreprise

| Type | Signification |
|------|----------------|
| `standalone` | Entreprise autonome |
| `holding` | Siège — peut créer / superviser des filiales |
| `subsidiary` | Filiale (`parent_id` → holding) |

### Contexte filiale (frontend)

`subsidiaryContext.js` + headers dédiés permettent au staff d’un holding d’agir dans le scope d’une filiale (banner `SubsidiaryContextBanner`).

### Offre Quitus & héritage

- Flag `with_quitus` / `withQuitus` au niveau **entreprise** (offre GIE + Quitus).
- Sur un **holding**, activer/désactiver l’offre propage vers les filiales (`syncSubsidiariesFromHolding`).
- Modules filiale plafonnés par ceux du siège (`PUT /group/subsidiaries/:id/modules`).
- Lien dossier Quitus (`quitus_societe_id`) **optionnel par company** (siège ou filiale).

### API groupe

Préfixe `/api/group` (auth + droits holding) :

- `GET /overview` — vue consolidée (`holding.withQuitus`, `holding.modules`, `holding.quitusSocieteId` ; filiales avec modules / `withQuitus` / `quitusSocieteId`)
- `GET|POST /subsidiaries` — liste / création (héritage modules + offre Quitus du siège)
- `PATCH /subsidiaries/:id/status`
- `PUT /subsidiaries/:id/modules` — pilotage modules par le siège
- `POST /sync-subsidiaries` — propage offre Quitus + plafond modules vers toutes les filiales

---

## 7. Authentification & autorisation

### Flux

1. `POST /api/auth/login` `{ username, password }` → `{ token, user }`
2. Front stocke `authToken` + `user` dans `localStorage`
3. Requêtes suivantes : `Authorization: Bearer <token>`
4. Middlewares API : `authenticate`, `requirePlatformStaff`, `requireCompanyStaff`, `requireEmployee`, `requireRole`, `requireSuperAdmin`
5. 401 côté client → redirection `/login`

### Login email

`POST /api/auth/login-email` — envoi magic link / token temporaire (`tempToken`). SMTP optionnel.

### Permissions staff GIE

Table `platform_user_permissions` : par module admin (`dashboard`, `entreprises`, …) niveau `read` | `write` (absence = `none`).  
Préréglages par rôle dans `defaultPermissionsForRole` (front + back alignés).

### Comptes de démo (après `npm run seed` dans `gie_api`)

| Profil | Identifiants |
|--------|----------------|
| Super-admin | `admin.gie@k-polygone.fr` (mot de passe via `SEED_SUPER_ADMIN_PASSWORD`) — `/login` |
| Admin entreprise | `admin` / `admin123` — `/connexxionn` |
| Employé | `employe` / `employe123` (ou `jeanne@gmail.com`) — `/connexxionn` |

Un seul bootstrap : `npm run seed` (super-admin réel + entreprise démo + données). `seed:minimal` est un alias.

En mode mock JSON, les mêmes comptes (et variantes) sont simulés dans `authService.js` sans API.

---

## 8. Carte API (contrat front ↔ back)

Base URL : `http://localhost:3002/api`  
Docs interactives : [http://localhost:3002/api/docs](http://localhost:3002/api/docs)  
Spec brute : `GET /api/openapi.json`  
Matrice permissions : `GET /api/permissions/matrix`

### Commun

| Méthode | Route | Description |
|---------|-------|-------------|
| GET | `/health` | Santé |
| POST | `/auth/login` | Connexion JWT |
| POST | `/auth/login-email` | Connexion email |

### Administration (`/admin/*` — staff plateforme)

| Préfixe | Exemples |
|---------|----------|
| `/admin/companies` | stats, liste, CRUD, modules, statut, delete |
| `/admin/platform` | accounts, gie-users, modules, activity, settings |

### RH entreprise (`/rh/*` — staff entreprise)

| Préfixe | Opérations typiques |
|---------|---------------------|
| `/rh/employes` | GET liste/détail, POST, PATCH, DELETE |
| `/rh/departements` | CRUD |
| `/rh/conges` | liste, création, PATCH statut |
| `/rh/paie` | liste, generate, auto-generate, PATCH statut |
| `/rh/documents` | dossiers + fichiers |
| `/rh/offres` | recrutement CRUD |
| `/rh/presences` | CRUD |
| `/rh/evaluations` | CRUD |

### Groupe

| Préfixe / route | Rôle |
|-----------------|------|
| `GET /group/overview` | Vue consolidée siège + filiales |
| `GET\|POST /group/subsidiaries` | Liste / créer filiale |
| `PATCH /group/subsidiaries/:id/status` | Activer / suspendre |
| `PUT /group/subsidiaries/:id/modules` | Modules filiale (plafond siège) |
| `POST /group/sync-subsidiaries` | Sync offre Quitus + modules |

Scope filiale : header `x-company-id` (ou `?companyId`) — **403** si non autorisé (pas de fallback silencieux).

### Employé (`/employee/*`)

| Préfixe | Rôle |
|---------|------|
| `/employee/me` | Profil |
| `/employee/conges` | Mes congés |
| `/employee/bulletins` | Mes bulletins |

### Paramètres entreprise

| Préfixe | Rôle |
|---------|------|
| `/settings/entreprise` | GET/PUT settings, profile, suggest-prefix matricule |
| `GET\|PUT\|DELETE /settings/entreprise/quitus` | Offre + lien société Quitus (scopable `x-company-id`) |
| `POST /settings/entreprise/quitus/sync-modules` | Aligner modules GIE sur Quitus |

Session utilisateur (`/auth/login`, `/auth/me`) : `withQuitus`, `quitusSocieteId`, `companyType`, `parentId`.

---

## 9. Modèle de données (SQLite)

Principales tables (migrations `gie_api/src/db/migrations.js` + schéma seed) :

| Table | Rôle |
|-------|------|
| `companies` | Entreprises (type, parent, pays, `with_quitus`, `quitus_societe_id`, soft-delete) |
| `company_modules` | Modules activés |
| `company_settings` / MT | Paramètres RH, paie auto, identité |
| `users` | Comptes (rôle, `company_id`, statut) |
| `platform_user_permissions` | Droits staff GIE |
| `platform_settings` | Config globale |
| `employes` | Fiches RH (`company_id`, soft-delete) |
| `departements` | Organisation |
| `conges` | Demandes de congé |
| `bulletins_paie` | Bulletins |
| `document_dossiers` / `document_fichiers` | GED RH |
| `offres_emploi` | Recrutement |
| `presences` | Pointages |
| `evaluations` | Performances |

Isolation : presque toutes les entités métier portent `company_id` ; le middleware / `companyScope` filtre selon le JWT (et le contexte filiale).

---

## 10. Organisation du code frontend

```
gie_platform/src/
├── pages/           # Écrans par domaine (RH, SuperAdmin, MonEspaceRh, CRM…)
├── layouts/         # AdminLayout, MainLayout, EmployeeLayout
├── components/      # UI métier + shadcn + navigation
├── services/        # Pont données (API ou mock JSON)
├── constants/       # routes, rôles, modules sidebar
├── utils/           # authRedirect, matricule, hiérarchie…
├── styles/          # CSS par module
├── router.jsx       # Arbre de routes
└── docs/            # Documentation (cette fiche, API_BACKEND.md)
```

Services RH / plateforme alignés sur l’API :  
`authService`, `employesService`, `congesService`, `paieService`, `departementsService`, `documentsRhService`, `presencesService`, `evaluationsService`, `recrutementService`, `entrepriseService`, `companiesService`, `adminPlatformService`, `groupService`, `employeePortalService`, `subsidiaryContext`.

---

## 11. Organisation du code backend

```
gie_api/src/
├── index.js / app.js     # Bootstrap Express + montage routes
├── config.js
├── db.js + db/migrations.js
├── middleware/           # auth, groupAuth
├── routes/
│   ├── auth.js
│   ├── admin/            # companies, platform
│   ├── rh/               # employes, conges, paie, …
│   ├── employee/
│   ├── group/
│   └── settings/
├── services/             # Logique métier + accès SQL
├── constants/            # roles, companyTypes
├── domain/               # règles (ex. solde congés)
└── docs/                 # Swagger, matrice permissions
```

---

## 12. Démarrage local (parcours complet)

### Terminal 1 — API

```bash
cd gie_api
npm install
cp .env.example .env
npm run demo:reset    # seed + paie démo (ou : npm run seed)
npm run dev           # http://localhost:3002
```

Démo Vercel : après push, reseed Postgres — voir `DEPLOY_DEMO.md`.

### Terminal 2 — Frontend

```bash
cd gie_platform
npm install
# .env avec VITE_USE_MOCK_JSON=false et VITE_API_BASE_URL=…
npm run dev           # http://localhost:5173
```

### Vérification branchement 3 portails

```bash
cd gie_api && npm test
```

---

## 13. État d’avancement

| Domaine | Frontend | API | Notes |
|---------|----------|-----|--------|
| Auth JWT + rôles | Oui | Oui | Mock local possible |
| Admin entreprises / modules / staff GIE | Oui | Oui | Permissions granulaires |
| RH employés / départements / congés | Oui | Oui | Multi-tenant |
| RH paie / documents | Oui | Oui | Génération auto paie |
| RH présences / recrutement / évaluations | Oui | Oui | |
| Vue groupe holding–filiales | Oui | Oui | |
| Portail employé | Oui | Oui (profil, congés, bulletins) | Formations à venir |
| CRM / Factures / Produits / Projets | UI présente | Non | Marqués « À venir » Swagger |
| Formations (employé & RH) | UI | Partiel / mock | À brancher |

---

## 14. Sécurité & bonnes pratiques

- Ne jamais committer `.env` (secrets JWT, SMTP).
- Changer `JWT_SECRET` en production.
- Tokens uniquement en `Authorization: Bearer` ; pas dans l’URL.
- Soft-delete sur employés, entreprises, offres, etc. (`deleted_at`).
- Actions critiques plateforme réservées à `super_admin` + `gie_support`.
- CORS restreint à l’origine frontend configurée.

---

## 15. Documentation associée

| Document | Contenu |
|----------|---------|
| `gie_platform/src/docs/API_BACKEND.md` | Notes endpoints historiques (partiel — préférer Swagger) |
| `gie_platform/src/docs/DEPLOY_RH.md` | **Checklist déploiement RH-only** (Nginx, PM2, seed minimal) |
| `gie_platform/README.md` | Quick start frontend |
| `gie_api/README.md` | Quick start API + seed |
| `http://localhost:3002/api/docs` | **Source de vérité** des endpoints |

---

## 16. Glossaire rapide

| Terme | Définition |
|-------|------------|
| **GIE** | Gestion Intégrée des Entreprises — nom de la plateforme |
| **Entreprise cliente** | Tenant isolé par `company_id` |
| **Holding** | Entreprise siège pouvant gérer des filiales |
| **Module** | Fonctionnalité activable (`rh`, `crm`, …) |
| **Staff plateforme** | Utilisateurs GIE (`super_admin`, finance, support, ops) |
| **Staff entreprise** | `company_admin` / `rh_manager` |
| **Mock JSON** | Mode front sans API, via `public/data/` |

---

*Fiche générée à partir du code des dépôts `gie_platform` et `gie_api`. Pour le détail opérationnel des payloads, se référer à Swagger.*
