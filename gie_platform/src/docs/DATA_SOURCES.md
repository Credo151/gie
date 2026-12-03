# Sources de données (Option B : JSON en dev)

Ce document décrit comment l'application charge ses données en **développement** (fichiers JSON) et en **production** (API backend).

---

## En développement (JSON)

### Configuration

- **Variable d'environnement** : `VITE_USE_MOCK_JSON=true` **OU** ne pas définir `VITE_API_BASE_URL`
- **Source** : fichiers dans `public/data/`

### Fichiers JSON

| Fichier | Contenu |
|---------|---------|
| `public/data/factures.json` | Liste des factures |
| `public/data/dashboard.json` | Statistiques du dashboard |
| `public/data/clients.json` | Liste des clients (recherche) |
| `public/data/nouvelleFactureConfig.json` | Labels et config de la page Nouvelle facture |

### Comportement

- Les services (`factureService`, `dashboardService`) chargent les données via `fetch('/data/xxx.json')`
- Les pages appellent les services au montage via `useEffect`
- Aucun backend n'est requis

---

## En production (API)

### Configuration

- **Variable d'environnement** : `VITE_USE_MOCK_JSON=false` et `VITE_API_BASE_URL=https://api.mondomaine.com/api`
- **Source** : endpoints REST du backend

### Endpoints attendus

| Service | Endpoint | Méthode |
|---------|----------|---------|
| Factures | `GET /factures` | Avec `Authorization: Bearer <token>` |
| Dashboard | `GET /dashboard/resume` | Avec `Authorization: Bearer <token>` (cartes, graphiques, points à traiter) |

### Comportement

- Les services envoient des requêtes HTTP vers l'API
- Le token JWT (localStorage) est automatiquement ajouté aux headers
- Le backend doit retourner le même format de données que les JSON

---

## Fichier .env

Exemple pour **développement** (JSON) :

```env
# Option B : utiliser les JSON dans public/data/
VITE_USE_MOCK_JSON=true
```

Exemple pour **production** (API) :

```env
VITE_USE_MOCK_JSON=false
VITE_API_BASE_URL=https://api.gie-platform.com/api
```

---

## Récapitulatif

| Contexte | VITE_USE_MOCK_JSON | VITE_API_BASE_URL | Source |
|----------|--------------------|-------------------|--------|
| Dev sans backend | `true` (ou non défini) | non défini | `public/data/*.json` |
| Dev avec backend | `false` | `http://localhost:3000/api` | API locale |
| Production | `false` | `https://api.../api` | API réelle |
