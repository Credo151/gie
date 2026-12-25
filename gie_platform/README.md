# GIE Platform — Frontend

Application web (SPA) de la plateforme GIE (Gestion Intégrée des Entreprises). Elle regroupe trois
portails servis par la même application :

| Portail | Adresse | Utilisateurs |
|---|---|---|
| Administration GIE | `/super-admin/*` | Staff plateforme (super-admin, finance, support, ops) |
| Espace entreprise | `/admin/*` (RH sous `/admin/rh/*`) | Admin entreprise, responsable RH, gestionnaires |
| Portail employé | `/mon-espace/*` | Collaborateurs |

Pages publiques : `/login`, `/inscription`, `/tarifs`, `/paiement/:token` (paiement d'une facture),
`/mot-de-passe-oublie`, `/definir-mot-de-passe`, `/confirmer-email`. Connexion de démonstration :
`/connexxionn` (non liée depuis l'accueil).

## Démarrage rapide

```bash
npm install
cp .env.example .env     # mode API par défaut (gie_api sur http://localhost:3002)
npm run dev              # http://localhost:5173
```

Lancez l'API en parallèle (`cd ../gie_api && npm run demo:reset && npm run dev`).

| Script | Rôle |
|---|---|
| `npm run dev` | Serveur de développement Vite |
| `npm run build` | Build de production (`dist/`) |
| `npm run preview` | Prévisualiser le build |
| `npm run lint` | ESLint |

## Variables d'environnement

Lues **au moment du build** (Vite) :

| Variable | Rôle |
|---|---|
| `VITE_API_BASE_URL` | URL de l'API, ex. `http://localhost:3002/api` ou `/api` si front et API sont sur le même domaine |
| `VITE_USE_MOCK_JSON` | `true` : mode sans backend (JSON de `public/data/` + `localStorage`) |
| `VITE_DEMO_MODE` | `true` : déconnexion vers `/connexxionn` (démo commerciale) |
| `VITE_FINANCE_DEMO` | `true` : données fictives de présentation pour le module Finance |
| `VITE_MOCK_SUPER_ADMIN_PASSWORD` | Mot de passe super-admin simulé, en mode mock uniquement |

Un build de production **refuse de démarrer** sans `VITE_API_BASE_URL` (sauf `VITE_USE_MOCK_JSON=true`
explicite). Détails : [`src/docs/DATA_SOURCES.md`](src/docs/DATA_SOURCES.md).

## Comptes de démonstration

Après le seed de l'API — la connexion se fait **par e-mail** :

| Profil | E-mail | Mot de passe |
|---|---|---|
| Super-admin | `admin.gie@k-polygone.fr` | valeur de `SEED_SUPER_ADMIN_PASSWORD` (API) |
| Admin entreprise | `admin@gie-platform.com` | `admin123` |
| Employé | `jeanne@gmail.com` | `employe123` |

## Session et sécurité

- La session voyage dans un cookie **HttpOnly** `gie_session` posé par l'API : aucun jeton n'est
  stocké dans le navigateur (seul le profil `user` est gardé en `localStorage` pour l'affichage).
- `src/services/apiClient.js` intercepte `fetch` vers l'API : `credentials: "include"`, en-tête
  anti-CSRF `X-Requested-With`, redirection vers la connexion sur `401`, vers
  `/changer-mot-de-passe` sur `PASSWORD_CHANGE_REQUIRED`.
- Les écrans sont filtrés par rôle et par modules activés (`src/constants/sidebarModules.js`) ;
  l'API applique les mêmes règles côté serveur.

## Fonctionnalités

| Domaine | État |
|---|---|
| Authentification (e-mail + mot de passe, mot de passe oublié, invitation, changement d'e-mail) | Branché API |
| Administration GIE : entreprises, demandes d'inscription, comptes, modules, utilisateurs GIE, journal, offres & tarifs, paramètres | Branché API (Finances : partiel) |
| RH : employés, départements, congés, paie, présences, recrutement, performances, documents, vue groupe | Branché API |
| Impôts : charges sociales et impôts sur salaires | Branché API (autres sous-pages : « Bientôt disponible ») |
| CRM : clients (import / export), groupes, tickets d'assistance | Branché API |
| Facturation : factures, encaissements, relances, notes de crédit, abonnements, codes promo, paiement en ligne | Branché API |
| Produits : catalogue, catégories, entrepôts, transferts de stock | Branché API |
| Produits : bons de commande | Interface seule |
| Produits : fournisseurs, étiquettes, rendement, configurations produits | « Bientôt disponible » |
| Projets : liste, tableau Kanban, tâches, messagerie, activité | Branché API |
| Administrations : clients partenaires, contrats, agenda, documents internes | Branché API |
| Comptabilité / Finance (offre GIE + Quitus, lecture seule) | Branché API (états : « Bientôt disponible ») |
| Paramètres : entreprise, fiscalité, paiements, rôles et utilisateurs | Branché API |
| Portail employé : profil, congés, bulletins, projets, notifications | Branché API |
| Formations (RH et employé), Statistiques | « Bientôt disponible » |

## Technologies

React 19 · Vite 7 · React Router 7 · Tailwind CSS 4 + composants Radix / shadcn · Recharts ·
jsPDF et pdf.js (factures, bulletins) · Leaflet (cartes) · lecture / écriture Excel et CSV.

## Structure

```
src/
├── main.jsx / App.jsx / router.jsx   # Point d'entrée et arbre de routes
├── layouts/        # AdminLayout (super-admin), MainLayout (entreprise), EmployeeLayout
├── pages/          # Écrans par domaine (SuperAdmin, RessourcesHumaines, CRM, GestionFactures,
│                   #   GestionProduits, GestionProjets, Administrations, Comptabilite, Impots,
│                   #   Parametres, MonEspaceRh…)
├── components/     # UI partagée, navigation, routage (RequireAuth)
├── services/       # Un service par domaine (API ou mock JSON) + apiClient.js
├── constants/      # Routes, rôles, modules et menus
├── utils/          # PDF, montants, paie, imports, redirections…
├── payroll/        # Modèles de bulletins
├── i18n/           # Traductions
├── mocks/          # Échantillons pour le mode sans API
└── docs/           # Documentation du projet
```

## Documentation

| Document | Contenu |
|---|---|
| [`src/docs/FICHE_PROJET.md`](src/docs/FICHE_PROJET.md) | Fiche projet complète (architecture, portails, données, état d'avancement) |
| [`src/docs/API_BACKEND.md`](src/docs/API_BACKEND.md) | Contrat front ↔ API |
| [`../gie_api/docs/API_INTEGRATION.md`](../gie_api/docs/API_INTEGRATION.md) | Référence complète de l'API et guide d'intégration |
| [`src/docs/DATA_SOURCES.md`](src/docs/DATA_SOURCES.md) | Modes de données (API / mock JSON) |
| [`src/docs/DEPLOY_RH.md`](src/docs/DEPLOY_RH.md) | Déploiement en production (Docker ou Nginx + PM2) |
| [`src/docs/DEPLOY_DEMO.md`](src/docs/DEPLOY_DEMO.md) | Déploiement de la démo Vercel |
| [`src/docs/DEMO_SCENARIO.md`](src/docs/DEMO_SCENARIO.md) | Scénario de démonstration commerciale |
