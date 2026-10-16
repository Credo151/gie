# GIE Platform - Frontend

Plateforme de Gestion Intégrée des Entreprises (GIE).

## 🚀 Démarrage rapide

```bash
# Installer les dépendances
npm install

# Lancer le serveur de développement
npm run dev

# Build pour la production
npm run build
```

## 🔑 Identifiants par Défaut

Pour tester l'application sans backend, utilisez ces identifiants :

- **Nom d'utilisateur :** `admin`
- **Mot de passe :** `admin123`
- **Email :** `admin@gie-platform.com`

Ces identifiants permettent d'accéder au dashboard en mode développement.

## 📁 Structure du Projet

```
src/
├── components/       # Composants réutilisables
├── pages/           # Pages de l'application
│   ├── Login.jsx    # Page de connexion
│   └── Dashboard.jsx # Page principale après connexion
├── services/        # Services API
│   └── authService.js # Service d'authentification
├── styles/          # Fichiers CSS
├── router.jsx       # Configuration des routes
└── main.jsx         # Point d'entrée
```

## 🌐 Configuration Backend

Pour connecter le backend, créez un fichier `.env` à la racine :

```env
VITE_USE_MOCK_JSON=false
VITE_API_BASE_URL=http://localhost:3001/api
```

Consultez [src/docs/API_BACKEND.md](src/docs/API_BACKEND.md) pour la documentation complète de l'API.

## ✨ Fonctionnalités

- ✅ Page de connexion avec validation
- ✅ Authentification par username/password
- ✅ Authentification par email (magic link)
- ✅ Gestion des erreurs et états de chargement
- ✅ Stockage sécurisé des tokens
- ✅ Redirection automatique après connexion
- ✅ Interface responsive (mobile, tablette, desktop)
- ✅ Identifiants par défaut pour le développement

## 🛠️ Technologies Utilisées

- React 18
- Vite
- React Router
- CSS3

## 📝 Notes

- Les tokens sont stockés dans `localStorage`
- Les identifiants par défaut fonctionnent uniquement en développement
- En production, le backend est requis pour l'authentification
