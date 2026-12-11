# Documentation de l'API Backend

Cette page décrit les endpoints attendus pour le backend.

## Configuration

Créez un fichier `.env` à la racine du projet avec :

```env
VITE_USE_MOCK_JSON=false
VITE_API_BASE_URL=http://localhost:3002/api
```

> **Note :** le port `3002` est utilisé par défaut car `3000` est souvent occupé localement.

## Identifiants (API seed)

Après `npm run seed` dans `gie_api` :

- **Admin :** `admin` / `admin123`
- **Employé :** `employe` / `employe123` ou `jeanne@gmail.com` / `employe123` (Jeanne Dubois, id 2)

En mode JSON mock (`VITE_USE_MOCK_JSON=true`), les identifiants dev du frontend restent utilisables sans API.

## Endpoints Requis

### 1. POST /auth/login

**Description :** Connexion avec nom d'utilisateur et mot de passe

**Request Body :**
```json
{
  "username": "string",
  "password": "string"
}
```

**Response Success (200) :**
```json
{
  "token": "jwt-token-string",
  "user": {
    "id": "string",
    "username": "string",
    "email": "string",
    "role": "string",
    "companyId": "number|null",
    "companyType": "holding|subsidiary|standalone",
    "parentId": "number|null",
    "withQuitus": "boolean",
    "quitusSocieteId": "string|null"
  }
}
```

**Response Error (401) :**
```json
{
  "message": "Nom d'utilisateur ou mot de passe incorrect"
}
```

### 2. POST /auth/login-email

**Description :** Connexion avec email (magic link)

**Request Body :**
```json
{
  "email": "user@example.com"
}
```

**Response Success (200) :**
```json
{
  "message": "Email envoyé avec succès",
  "tempToken": "temporary-token-string"
}
```

**Response Error (400) :**
```json
{
  "message": "Email invalide"
}
```

### 3. GET /rh/employes

**Description :** Liste des employés (format identique à `public/data/employes.json`)

**Headers :** `Authorization: Bearer <token>`

**Response Success (200) :** `Array<Employe>`

### 4. GET /rh/employes/:id

**Description :** Détail d'un employé

**Headers :** `Authorization: Bearer <token>`

**Response Success (200) :** `Employe`

**Response Error (404) :** employé introuvable

## Structure des Données

### User Object
```json
{
  "id": "string",
  "username": "string",
  "email": "string",
  "role": "string",
  "companyId": "number|null",
  "companyType": "holding|subsidiary|standalone",
  "parentId": "number|null",
  "withQuitus": "boolean",
  "quitusSocieteId": "string|null",
  "createdAt": "datetime",
  "updatedAt": "datetime"
}
```

## Groupe (holding) & Quitus

Préfixe `/api/group` — réservé admin siège (`requireHoldingAdmin`) :

| Méthode | Route | Description |
|---------|-------|-------------|
| GET | `/group/overview` | Siège + filiales (`withQuitus`, `modules`, `quitusSocieteId`) |
| GET\|POST | `/group/subsidiaries` | Liste / créer (héritage modules + offre Quitus) |
| PATCH | `/group/subsidiaries/:id/status` | Activer / suspendre |
| PUT | `/group/subsidiaries/:id/modules` | Modules filiale (plafond = siège) |
| POST | `/group/sync-subsidiaries` | Propage offre Quitus + modules |

Lien Quitus (scopable filiale via `x-company-id`) :

| Méthode | Route |
|---------|-------|
| GET\|PUT\|DELETE | `/settings/entreprise/quitus` |
| POST | `/settings/entreprise/quitus/sync-modules` |

Un `x-company-id` (ou `?companyId`) non autorisé répond **403** (pas de fallback silencieux).

Référence complète : `FICHE_PROJET.md` §8 + OpenAPI `http://localhost:3002/api/docs`.

## Stockage Local

Le frontend stocke automatiquement :
- `authToken` : JWT token d'authentification
- `user` : Objet utilisateur connecté
- `tempToken` : Token temporaire pour la connexion par email

## Notes

- Les tokens JWT doivent être inclus dans les headers des requêtes suivantes
- Format du header : `Authorization: Bearer <token>`
- Le token est stocké dans `localStorage` par le frontend
- En cas d'erreur 401, le frontend redirige vers `/login`

