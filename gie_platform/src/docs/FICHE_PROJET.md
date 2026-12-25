# Fiche projet GIE Platform

Document de référence : produit, architecture, portails, données, sécurité, état d'avancement.
Dépôt : `gie/` (monorepo) · Mise à jour : décembre 2026.

---

## 1. Identité du projet

| Élément | Détail |
|---|---|
| **Nom** | GIE Platform |
| **Signification** | Gestion Intégrée des Entreprises |
| **Objet** | Plateforme SaaS multi-entreprises : administration plateforme, back-office entreprise (RH, commercial, stocks, projets, administration), portail collaborateur, comptabilité via Quitus |
| **Modèle** | Multi-tenant (une entreprise = un `company_id`) + groupes siège / entreprises mères / filiales |
| **Dépôt de référence** | GitHub, miroir automatique vers GitLab `k-polygone/gie` (`.github/workflows/mirror-gitlab.yml`) |

### Contenu du dépôt

| Dossier | Rôle | Stack |
|---|---|---|
| **`gie_platform/`** | Frontend SPA | React 19, Vite 7, React Router 7, Tailwind 4, Radix / shadcn, Recharts, jsPDF, pdf.js, Leaflet |
| **`gie_api/`** | Backend REST | Node 20+, Express 5, SQLite (`better-sqlite3`) ou PostgreSQL (`pg`), JWT, bcrypt, Helmet, express-rate-limit, Nodemailer / Resend, Swagger |
| `api/index.js` + `vercel.json` | Démo Vercel (front + API serverless sur le même domaine) | Vercel, PostgreSQL |
| `Dockerfile` + `docker-compose.yml` | Production conteneurisée (front + API sur un port, PostgreSQL 16) | Docker |
| `scripts/` | Outils (reseed de la démo Vercel) | Bash |

---

## 2. Vision produit

GIE centralise la gestion opérationnelle des entreprises clientes :

1. **Portail Administration GIE** (`/super-admin`) — staff plateforme : demandes d'inscription,
   entreprises, comptes, modules, quotas d'employés, contrôle TVA, offres & tarifs, utilisateurs GIE,
   journal, paramètres.
2. **Espace entreprise** (`/admin`) — administrateur, responsable RH et gestionnaires d'une société :
   RH et paie, CRM, facturation, produits et stocks, projets, administration, comptabilité Quitus,
   paramètres.
3. **Portail collaborateur** (`/mon-espace`) — employé : profil, congés, bulletins, projets, notifications.

Offres commerciales : **GIE seul** ou **GIE + Quitus** (ajoute le module Finance alimenté par la
comptabilité Quitus).

---

## 3. Architecture globale

```
┌──────────────────────┐   cookie HttpOnly gie_session    ┌──────────────────────┐
│   gie_platform       │ ───────────────────────────────► │      gie_api         │
│   Vite :5173 (dev)   │   + X-Requested-With (CSRF)      │   Express :3002      │
│   services/*         │   VITE_API_BASE_URL = …/api      │   /api/*             │
│   apiClient.js       │ ◄─────────────────────────────── │   services/ + db/    │
└──────────────────────┘              JSON                └──────────┬───────────┘
         │ VITE_USE_MOCK_JSON=true                                    │
         ▼                                              SQLite (local) / PostgreSQL
   public/data/*.json                                                 │
                                         ┌────────────────────────────┼─────────────┐
                                         ▼                            ▼             ▼
                                   Quitus (compta)            KPPAY (paiement)   Resend / SMTP
```

### Déploiements

| Cible | Front | API | Base | Guide |
|---|---|---|---|---|
| Local | `npm run dev` (5173) | `npm run dev` (3002) | SQLite `data/gie.sqlite` | `gie_api/README.md` |
| Démo commerciale | Vercel (build `VITE_DEMO_MODE=true`) | Fonction Vercel `api/index.js` | PostgreSQL | `DEPLOY_DEMO.md` |
| Production Docker | Servi par `server.prod.js` | Même conteneur, port 3002 | PostgreSQL 16 (compose) | `DEPLOY_RH.md` §A |
| Production classique | Nginx (`dist/`) | PM2 | PostgreSQL ou SQLite | `DEPLOY_RH.md` §B |

### Modes de données (frontend)

`src/services/dataConfig.js` :

| Condition | Comportement |
|---|---|
| `VITE_USE_MOCK_JSON=true` | JSON de `public/data/` + `localStorage` |
| `VITE_API_BASE_URL` défini | Appels REST vers `gie_api` |
| Ni l'un ni l'autre | Mock en développement ; **refus de démarrer** en build de production |

Détails : [`DATA_SOURCES.md`](./DATA_SOURCES.md).

---

## 4. Stack technique détaillée

### Frontend (`gie_platform`)

| Couche | Choix |
|---|---|
| UI | React 19 + JSX, composants Radix / shadcn, icônes Lucide |
| Build | Vite 7 |
| Routage | React Router 7 (layouts + routes imbriquées, gardes `RequireAuth`) |
| Styles | CSS historiques par module + Tailwind 4 |
| Graphiques / cartes | Recharts, Leaflet |
| Documents | jsPDF (factures, bulletins), pdf.js (lecture de factures reçues), Excel / CSV (import-export) |
| Session | Cookie HttpOnly posé par l'API ; profil `user` en `localStorage` |
| Données | `src/services/*` (un service par domaine) + `apiClient.js` |
| Langues | `src/i18n/` |

**Layouts**

| Layout | Routes | Public |
|---|---|---|
| (aucun) | `/login`, `/connexxionn`, `/inscription`, `/tarifs`, `/paiement/:token`, mots de passe | Visiteurs |
| `AdminLayout` | `/super-admin/*` | Staff plateforme |
| `MainLayout` | `/admin/*` | Staff entreprise |
| `EmployeeLayout` | `/mon-espace/*` | Employé |

Les anciennes adresses (`/admin/<page>` du super-admin, `/dashboard/*`, `/rh/*`) sont redirigées.

### Backend (`gie_api`)

| Couche | Choix |
|---|---|
| HTTP | Express 5, Helmet, CORS restreint (`CORS_ORIGIN`) |
| Base | SQLite (`DATABASE_PATH`) ou PostgreSQL (`DATABASE_URL`, migrations `src/db/pg/migrations/001…037`) |
| Auth | JWT HS256 (cookie `gie_session` ou Bearer), bcrypt, révocation par `token_version` |
| Protection | Anti-CSRF (`X-Requested-With`), limites de débit, masquage des erreurs 5xx, mode maintenance |
| E-mail | Resend ou SMTP (Nodemailer) ; sans configuration, mot de passe temporaire affiché au super-admin |
| Docs | Swagger UI `/api/docs`, `openapi.json`, matrice des permissions (hors production) |

---

## 5. Les trois portails

### 5.1 Administration GIE — `/super-admin`

**Rôles** : `super_admin`, `gie_support` (accès complet), `gie_finance`, `gie_ops` (droits par section).

| Section | Capacités |
|---|---|
| Tableau de bord | Vue consolidée, alertes de quota |
| Demandes | Dossiers d'inscription / démo (publics ou venus de Quitus) : approbation, refus |
| Entreprises | Création, statut, renommage, modules, offre Quitus, quota d'employés, effectif déclaré, contrôle TVA (factures reçues), connexion Quitus, suppression |
| Comptes | Comptes admin / RH des entreprises, renvoi des accès |
| Modules | Vue d'ensemble, modules par défaut, demandes de modules |
| Finances | Vue finances plateforme (partiel, données de démonstration possibles) |
| Offres & tarifs | Offres de la page publique `/tarifs` (brouillon, publication, ordre) |
| Utilisateurs GIE | Staff interne + permissions par section (`none` / `read` / `write`) |
| Journal | Activité plateforme |
| Paramètres | Identité, inscriptions publiques, maintenance, politique de mots de passe, quotas, KPPAY |

**Arrivée après connexion** : `/super-admin/dashboard`.

### 5.2 Espace entreprise — `/admin`

**Rôles** : `company_admin` (alias historique `admin`), `rh_manager`, `company_user` (gestionnaire
dont les droits viennent d'un **rôle d'entreprise** : `none` / `read` / `write` par module, plus les
actions `salaires_voir`, `paie_valider`, `employes_supprimer`).

| Module (clé) | Écrans | État |
|---|---|---|
| `rh` | Tableau de bord, employés, départements, congés, paie, présences, recrutement, performances, documents, vue groupe | Branché API (formations : à venir) |
| `rh` → Impôts | Charges sociales, impôts sur salaires | Branché API (autres sous-pages : à venir) |
| `crm` | Clients (import / export, rapport), groupes, tickets d'assistance | Branché API |
| `factures` | Factures, encaissements, relances, notes de crédit, abonnements, codes promo, lien de paiement en ligne | Branché API |
| `produits` | Catalogue, catégories, entrepôts et stocks, transferts | Branché API (bons de commande : interface seule ; fournisseurs, étiquettes, rendement : à venir) |
| `projets` | Liste, Kanban, tâches, messagerie par projet, badges d'activité | Branché API |
| `administrations` | Clients partenaires, contrats, agenda, documents internes | Branché API |
| `finances` | Comptabilité Quitus : tableau de bord, clients, fournisseurs (lecture seule) | Branché API, offre GIE + Quitus (états : à venir) |
| `statistiques` | — | À venir |
| Paramètres | Entreprise (profil, logo, localisation, KYC, matricules, types de congés, demandes de modules), fiscalité, paiements, rôles et utilisateurs | Branché API |

**Arrivée après connexion** : `/admin/dashboard`, ou `/admin/rh/tableau-de-bord` si seul le module RH est actif.

### 5.3 Portail employé — `/mon-espace`

**Rôle** : `employee` (compte lié à une fiche : `employeeId` + `companyId`).

| Écran | API |
|---|---|
| Accueil / profil | `GET /api/employee/me`, `GET /api/employee/entreprise` |
| Congés | `/api/employee/conges` (liste, soldes, types, demande, annulation) |
| Bulletins | `GET /api/employee/bulletins` |
| Projets | `/api/employee/projets` (tâches, messages, activité) |
| Notifications (cloche) | `/api/employee/notifications` |
| Formations | À venir |

**Arrivée après connexion** : `/mon-espace`.

### 5.4 Pages publiques

`/login`, `/inscription` (demande d'inscription ou de démo, avec documents KYC), `/tarifs`,
`/paiement/:token` (paiement d'une facture par le client final), `/mot-de-passe-oublie`,
`/definir-mot-de-passe`, `/confirmer-email`, `/connexxionn` (connexion de démo).

---

## 6. Modèle multi-entreprises et groupes

### Types d'entreprise

| Type | Signification | Parent |
|---|---|---|
| `standalone` | Entreprise autonome | — |
| `holding` | Siège du groupe | — |
| `mother` | Entreprise mère (ex. une zone, un pays) | Siège |
| `subsidiary` | Filiale | Mère ou siège directement |

### Pilotage du groupe

- L'admin d'un siège ou d'une mère voit la **vue groupe** (`/admin/rh/vue-groupe`), crée des
  filiales (avec KYC), active / suspend leurs modules (plafonnés par le siège) et synchronise
  l'offre Quitus (`/api/group/*`).
- Il agit dans le périmètre d'une filiale via l'en-tête `X-Company-Id` (bandeau de contexte filiale) :
  toute entité hors périmètre est refusée (`403`), sans repli silencieux.
- « Connecté en tant que » : consultation **lecture seule** d'1 h du compte admin d'une filiale.
- Le quota d'employés et l'effectif déclaré se calculent au niveau du groupe.

### Offre Quitus

- `with_quitus` par entreprise ; le module `finances` n'existe qu'avec Quitus.
- Le lien vers la société Quitus (`quitus_societe_id`) est posé **par Quitus** (callback), jamais
  saisi dans GIE.
- Les mères et filiales créées dans GIE obtiennent automatiquement leur société Quitus, et
  inversement (création depuis Quitus). Suppressions : chaque plateforme ne supprime que chez elle et
  notifie l'autre. Détails : [`gie_api/docs/QUITUS_SYNC_MERES_FILIALES.md`](../../../gie_api/docs/QUITUS_SYNC_MERES_FILIALES.md).

---

## 7. Authentification et autorisation

### Flux

1. `POST /api/auth/login` `{ email, password }` → cookie HttpOnly `gie_session` + `{ user }`.
2. Le front appelle l'API avec `credentials: "include"` et `X-Requested-With` (anti-CSRF).
3. `GET /api/auth/me` reconstruit la session au chargement.
4. Session refusée (`401`) si le compte est désactivé, l'entreprise supprimée ou le mot de passe changé.
5. Mot de passe temporaire : toutes les routes renvoient `PASSWORD_CHANGE_REQUIRED` jusqu'au changement.
6. Parcours associés : invitation par e-mail (« Définir mon mot de passe »), mot de passe oublié
   (code à 4 chiffres), changement d'e-mail avec confirmation.

Les outils et intégrations peuvent utiliser `Authorization: Bearer <jwt>` (voir
[`API_INTEGRATION.md`](../../../gie_api/docs/API_INTEGRATION.md) §4).

### Contrôles côté API

Middlewares : `authenticate`, `requirePlatformStaff`, `requireSuperAdmin`, `requireCompanyStaff`,
`requireEmployee`, `requireRole`, `requireModuleAccess`, `requireEnabledCompanyModule`,
`requireCompanyAction`, `requireHoldingAdmin`, `requireCompanyQuitusOffer`.

### Comptes de démonstration (après `npm run seed` dans `gie_api`)

| Profil | E-mail | Mot de passe |
|---|---|---|
| Super-admin | `admin.gie@k-polygone.fr` | valeur de `SEED_SUPER_ADMIN_PASSWORD` |
| Admin entreprise | `admin@gie-platform.com` | `admin123` |
| Employé (Jeanne Dubois) | `jeanne@gmail.com` | `employe123` |

---

## 8. Carte de l'API

Base : `http://localhost:3002/api` · Swagger : `/api/docs` (hors production).
Référence exhaustive (≈ 280 opérations, payloads, droits, exemples de clients) :
[`gie_api/docs/API_INTEGRATION.md`](../../../gie_api/docs/API_INTEGRATION.md).

| Domaine | Préfixes |
|---|---|
| Santé, docs | `/health`, `/docs`, `/openapi.json`, `/permissions/matrix` |
| Authentification | `/auth/*` |
| Public | `/public/platform-status`, `/public/pricing-plans`, `/public/applications`, `/public/paiement/*` |
| Administration GIE | `/admin/companies`, `/admin/applications`, `/admin/module-requests`, `/admin/platform` |
| RH | `/rh/employes`, `/rh/conges`, `/rh/paie`, `/rh/departements`, `/rh/offres`, `/rh/presences`, `/rh/evaluations`, `/rh/documents`, `/impots` |
| CRM | `/clients`, `/client-groups`, `/support-tickets` (alias `/tickets-assistance`), `/entrepots` |
| Facturation | `/factures`, `/factures/notes-credit`, `/factures/abonnements`, `/factures/codes-promo`, `/exchange-rates` |
| Produits | `/produits` (+ `categories`, `entrepots`, `mouvements`, `batch`) |
| Projets | `/projects` (alias `/projets`) |
| Administration | `/contrats`, `/agenda` |
| Finance / Quitus | `/finances`, `/quitus/societes` |
| Groupe | `/group/*` |
| Paramètres | `/settings/entreprise`, `/settings/fiscal`, `/settings/paiement`, `/settings/roles`, `/settings/users` |
| Tableau de bord, notifications | `/dashboard`, `/notifications` |
| Portail employé | `/employee/*` |
| Paiement | `/paiement/kppay`, webhook `/public/paiement/webhook/kppay` (HMAC) |
| Interne Quitus | `/internal/quitus/*` (secret partagé) |

---

## 9. Modèle de données

Migrations PostgreSQL : `gie_api/src/db/pg/migrations/` (001 à 037) ; SQLite : `src/db/migrations.js`.

| Domaine | Tables |
|---|---|
| Plateforme | `platform_settings`, `platform_user_permissions`, `activity_logs`, `pricing_plans`, `notifications` |
| Entreprises | `companies`, `company_modules`, `company_settings`, `company_applications`, `company_module_requests`, `company_roles`, `company_custom_permissions`, `employee_headcount_peaks`, `employee_quota_alerts`, `quitus_outbox` |
| Comptes | `users`, `password_resets` |
| RH | `employes`, `departements`, `conges`, `leave_types`, `bulletins_paie`, `presences`, `evaluations`, `offres_emploi`, `document_dossiers`, `document_fichiers` |
| Impôts | `tax_obligations`, `tax_declarations`, `tax_payments` |
| CRM | `clients`, `client_groups`, `support_tickets` |
| Facturation | `factures`, `facture_lignes`, `encaissements`, `facture_relances`, `notes_credit`, `note_credit_lignes`, `abonnements`, `codes_promo`, `factures_recues` |
| Produits | `produits`, `product_categories`, `product_warehouses`, `product_stock`, `stock_movements` |
| Projets | `projects`, `project_tasks`, `project_messages`, `project_message_reads` |
| Administration | `contrats`, `agenda_evenements` |

Isolation : les entités métier portent `company_id` ; l'API filtre selon la session et le contexte
filiale. Suppressions logiques (`deleted_at`) pour employés, entreprises, clients, produits, groupes…

---

## 10. Organisation du code frontend

```
gie_platform/src/
├── main.jsx / App.jsx / router.jsx
├── layouts/        # AdminLayout, MainLayout, EmployeeLayout
├── pages/          # SuperAdmin, RessourcesHumaines, Impots, CRM, GestionFactures, GestionProduits,
│                   # GestionProjets, Administrations, Comptabilite, Parametres, MonEspaceRh, pages publiques
├── components/     # UI, navigation, routage, composants métier (features/*)
├── services/       # Pont données (API ou mock) + apiClient.js
├── constants/      # routes, rôles, modules et menus
├── utils/          # PDF, montants, paie, imports, redirections…
├── payroll/        # Modèles de bulletins
├── i18n/ mocks/ hooks/
└── docs/           # Documentation (cette fiche, guides)
```

---

## 11. Organisation du code backend

```
gie_api/
├── server.prod.js        # Production Docker (front + API)
├── src/
│   ├── index.js / app.js # Démarrage + montage des routes
│   ├── config.js
│   ├── db/               # client SQLite / PostgreSQL, migrations
│   ├── middleware/       # auth, groupAuth, rateLimits, platformMaintenance, errorHandling
│   ├── routes/           # auth, admin, public, internal, rh, impots, crm, factures, produits,
│   │                     # projets, administrations, finances, quitus, group, settings, employee…
│   ├── services/         # logique métier + SQL
│   ├── domain/           # paie, soldes de congés, effectifs
│   ├── constants/        # rôles, types d'entreprise, préréglages fiscaux
│   └── docs/             # Swagger, matrice des permissions
├── scripts/              # seed, demo-prepare, migrations, tests
└── docs/                 # API_INTEGRATION.md, QUITUS_SYNC_MERES_FILIALES.md
```

---

## 12. Démarrage local

```bash
# Terminal 1 — API
cd gie_api
npm install
cp .env.example .env        # renseigner SEED_SUPER_ADMIN_PASSWORD
npm run demo:reset
npm run dev                 # http://localhost:3002

# Terminal 2 — Frontend
cd gie_platform
npm install
cp .env.example .env        # VITE_API_BASE_URL=http://localhost:3002/api
npm run dev                 # http://localhost:5173
```

Tests d'intégration (API lancée, base de démo) : `cd gie_api && npm test`.

---

## 13. État d'avancement

| Domaine | Frontend | API | Notes |
|---|---|---|---|
| Authentification, invitations, mots de passe, e-mail | Oui | Oui | Cookie HttpOnly, CSRF, révocation |
| Administration GIE (entreprises, demandes, modules, quotas, TVA, offres, staff, journal) | Oui | Oui | Finances plateforme : partiel |
| RH (employés, départements, congés, paie, présences, recrutement, évaluations, documents) | Oui | Oui | Paie automatique, quotas d'employés |
| Impôts sur la paie | Oui | Oui | Autres impôts : à venir |
| Vue groupe siège / mères / filiales | Oui | Oui | Lecture seule « connecté en tant que » |
| CRM (clients, groupes, tickets) | Oui | Oui | Import avec rapport |
| Facturation complète + paiement en ligne | Oui | Oui | Webhook KPPAY signé, synchronisation Quitus |
| Produits et stocks | Oui | Oui | Bons de commande sans API ; fournisseurs, étiquettes, rendement à venir |
| Projets (Kanban, messagerie, activité) | Oui | Oui | Aussi côté employé |
| Administrations (contrats, agenda, documents) | Oui | Oui | |
| Finance / Comptabilité Quitus | Oui | Oui (lecture) | Offre GIE + Quitus |
| Portail employé | Oui | Oui | Formations à venir |
| Formations, Statistiques | Écran « Bientôt » | Non | À venir |

---

## 14. Sécurité et bonnes pratiques

- Ne jamais committer de `.env` (JWT, e-mail, Quitus, KPPAY, base).
- `JWT_SECRET` ≥ 32 caractères obligatoire en production (sinon l'API refuse de démarrer).
- Session en cookie HttpOnly + Secure ; anti-CSRF par en-tête ; CORS limité aux origines configurées.
- Limites de débit sur la connexion, le mot de passe oublié, les formulaires publics et l'API.
- Erreurs 5xx masquées en production (`errorId` pour le support).
- Seeds destructifs bloqués en production ou sur PostgreSQL sans `ALLOW_DESTRUCTIVE_SEED=yes`.
- Actions critiques plateforme réservées à `super_admin` et `gie_support`.
- Intégrations serveur à serveur protégées par secret partagé (Quitus) ou signature HMAC (KPPAY).

---

## 15. Documentation associée

| Document | Contenu |
|---|---|
| `gie_api/docs/API_INTEGRATION.md` | **Référence complète de l'API** et guide d'intégration pour une solution tierce |
| `gie_api/docs/QUITUS_SYNC_MERES_FILIALES.md` | Contrat d'intégration GIE ↔ Quitus |
| `gie_api/README.md` | Installation, scripts, comptes, tests de l'API |
| `gie_platform/README.md` | Installation et fonctionnalités du frontend |
| `gie_platform/src/docs/API_BACKEND.md` | Contrat front ↔ API |
| `gie_platform/src/docs/DATA_SOURCES.md` | Modes de données (API / mock) |
| `gie_platform/src/docs/DEPLOY_RH.md` | Déploiement en production (Docker ou Nginx + PM2) |
| `gie_platform/src/docs/DEPLOY_DEMO.md` | Démo Vercel |
| `gie_platform/src/docs/DEMO_SCENARIO.md` | Scénario de démonstration commerciale |
| `gie_platform/src/docs/FICHE_PROJET_GIE.xlsx` | Version tableur de cette fiche |
| `http://localhost:3002/api/docs` | Swagger interactif (hors production) |

---

## 16. Glossaire

| Terme | Définition |
|---|---|
| **GIE** | Gestion Intégrée des Entreprises — nom de la plateforme |
| **Entreprise cliente** | Tenant isolé par `company_id` |
| **Siège (holding)** | Entreprise de tête d'un groupe |
| **Entreprise mère** | Entité intermédiaire (zone, pays) rattachée au siège |
| **Filiale** | Entité rattachée à une mère ou au siège |
| **Module** | Fonctionnalité activable : `rh`, `crm`, `factures`, `produits`, `projets`, `administrations`, `finances`, `statistiques` |
| **Offre GIE + Quitus** | Offre incluant la comptabilité Quitus et le module Finance |
| **Staff plateforme** | `super_admin`, `gie_finance`, `gie_support`, `gie_ops` |
| **Staff entreprise** | `company_admin`, `rh_manager`, `company_user` |
| **Rôle d'entreprise** | Ensemble de droits par module attribué à un gestionnaire `company_user` |
| **Mock JSON** | Mode front sans API, via `public/data/` |
