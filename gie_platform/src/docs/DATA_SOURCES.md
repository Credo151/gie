# Sources de données du frontend

Le frontend fonctionne selon deux modes, choisis **au moment du build** par
`src/services/dataConfig.js` :

| Mode | Source | Usage |
|---|---|---|
| **API** (normal) | Backend `gie_api` via `VITE_API_BASE_URL` | Développement avec API, démo, production |
| **Mock JSON** | Fichiers `public/data/*.json` + `localStorage` | Maquettes et développement de l'interface sans backend |

## Règles de sélection

| `VITE_USE_MOCK_JSON` | `VITE_API_BASE_URL` | `npm run dev` | `npm run build` |
|---|---|---|---|
| `true` | — | Mock JSON | Mock JSON |
| absent / `false` | défini | API | API |
| absent / `false` | absent | Mock JSON (repli en développement) | **Refus de démarrer** : message « Configuration manquante : VITE_API_BASE_URL doit être défini au moment du build production. » |

Il n'y a donc jamais de bascule silencieuse vers le mock sur un build de production.

## Mode API

```env
VITE_USE_MOCK_JSON=false
VITE_API_BASE_URL=http://localhost:3002/api   # local
# VITE_API_BASE_URL=/api                       # front et API sur le même domaine (Docker, Vercel)
# VITE_API_BASE_URL=https://api.exemple.com/api
```

- Les services de `src/services/` appellent l'API REST ; `apiClient.js` envoie le cookie de session
  HttpOnly (`credentials: "include"`) et l'en-tête anti-CSRF `X-Requested-With`.
- Aucun jeton n'est stocké dans le navigateur ; seul le profil `user` est gardé en `localStorage`.
- Toutes les données sont isolées par entreprise côté serveur.
- Contrat détaillé : [`API_BACKEND.md`](./API_BACKEND.md) ; référence complète :
  [`gie_api/docs/API_INTEGRATION.md`](../../../gie_api/docs/API_INTEGRATION.md).

Exceptions en mode API :

| Écran | Source |
|---|---|
| Formations (RH et employé) | Aucun endpoint : liste vide en attendant l'API |
| Bons de commande (Produits) | État local de l'écran (pas encore d'API) |
| Finance avec `VITE_FINANCE_DEMO=true` | Données fictives de présentation (`services/financeDemo.js`) |

## Mode mock JSON

```env
VITE_USE_MOCK_JSON=true
# Mot de passe super-admin simulé (ne pas committer la vraie valeur)
# VITE_MOCK_SUPER_ADMIN_PASSWORD=
```

- Les services chargent `fetch('/data/xxx.json')` puis conservent les modifications dans
  `localStorage` (CRUD local au navigateur).
- `authService` simule les comptes de démonstration, sans API.
- Pour revenir à des données propres : vider le `localStorage` du site.

### Fichiers `public/data/`

| Fichier | Contenu |
|---|---|
| `employes.json` | Employés |
| `departements.json` | Départements |
| `conges.json` | Demandes de congé |
| `bulletins-paie.json` | Bulletins de paie |
| `presences.json` | Pointages |
| `evaluations.json` | Évaluations |
| `offres-emploi.json` | Offres d'emploi |
| `formations.json` | Formations |
| `documents-rh.json` | Dossiers et fichiers RH |
| `clients.json` | Clients CRM |
| `entrepots.json` | Entrepôts |
| `factures.json` / `factures-detail.json` | Factures (liste / détail) |
| `codes-promo.json` | Codes promo |
| `nouvelleFactureConfig.json` | Libellés de l'écran « Nouvelle facture » |
| `projets.json` | Projets et tâches |
| `agenda-events.json` | Agenda |
| `dashboard.json` | Tableau de bord |

Ces fichiers servent aussi de **jeu de données au seed de l'API** (`gie_api/scripts/seed.js`) :
la démo Vercel les embarque pour `demo:reset`.

## Récapitulatif

| Contexte | `VITE_USE_MOCK_JSON` | `VITE_API_BASE_URL` | Source |
|---|---|---|---|
| Interface seule, sans backend | `true` | — | `public/data/*.json` |
| Développement avec API locale | `false` | `http://localhost:3002/api` | API locale |
| Docker / Vercel (même domaine) | `false` | `/api` | API |
| Production (domaines séparés) | `false` | `https://api.exemple.com/api` | API |
