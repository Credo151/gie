# Documentation de l'API Backend

Cette page décrit les endpoints attendus pour le backend.

## Configuration

Créez un fichier `.env` à la racine du projet avec :

```env
VITE_API_BASE_URL=http://localhost:3000/api
```

## Identifiants par Défaut pour le Développement

En mode développement, vous pouvez utiliser ces identifiants pour accéder au dashboard sans backend :

- **Nom d'utilisateur :** `admin`
- **Mot de passe :** `admin123`
- **Email :** `admin@gie-platform.com`

Ces identifiants permettent de tester l'application sans avoir besoin d'un backend fonctionnel.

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
    "role": "string"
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

## Structure des Données

### User Object
```json
{
  "id": "string",
  "username": "string",
  "email": "string",
  "role": "string",
  "createdAt": "datetime",
  "updatedAt": "datetime"
}
```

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

