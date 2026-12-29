# API GIE — Documentation de référence et guide d'intégration

> Version de l'API : 1.0.0 — backend `gie_api` (Node.js 20+, Express 5).
> Ce document décrit **toutes** les routes montées par `src/app.js` (~280 opérations), le modèle
> de sécurité, les conventions d'échange, et la marche à suivre pour brancher une solution tierce
> (ERP, site web, application mobile, outil de BI, passerelle de paiement, Quitus…).

---

## Sommaire

1. [Vue d'ensemble](#1-vue-densemble)
2. [Environnements et URL de base](#2-environnements-et-url-de-base)
3. [Conventions d'échange](#3-conventions-déchange)
4. [Authentification et session](#4-authentification-et-session)
5. [Protection CSRF et CORS](#5-protection-csrf-et-cors)
6. [Multi-entreprise : groupe, siège, filiales](#6-multi-entreprise--groupe-siège-filiales)
7. [Rôles, modules et permissions](#7-rôles-modules-et-permissions)
8. [Limites (débit, taille, maintenance)](#8-limites-débit-taille-maintenance)
9. [Erreurs et codes de statut](#9-erreurs-et-codes-de-statut)
10. [Référence des endpoints](#10-référence-des-endpoints)
11. [Modèles de données et exemples de payloads](#11-modèles-de-données-et-exemples-de-payloads)
12. [Intégrations serveur à serveur (webhooks, Quitus)](#12-intégrations-serveur-à-serveur)
13. [Guide d'intégration pas à pas](#13-guide-dintégration-pas-à-pas)
14. [Exemples de clients (cURL, Node.js, Python, navigateur)](#14-exemples-de-clients)
15. [Limites actuelles et recommandations](#15-limites-actuelles-et-recommandations)
16. [Annexes : variables d'environnement, checklist](#16-annexes)

---

## 1. Vue d'ensemble

L'API GIE est une API **REST/JSON** qui sert la plateforme de gestion d'entreprise GIE. Elle expose
trois « portails » qui partagent la même API mais pas les mêmes droits :

| Portail | Utilisateurs | Préfixes principaux |
|---|---|---|
| **Administration GIE** (plateforme) | Staff GIE : `super_admin`, `gie_finance`, `gie_support`, `gie_ops` | `/api/admin/*` |
| **Espace entreprise** | `company_admin`, `rh_manager`, `company_user` | `/api/rh/*`, `/api/factures/*`, `/api/clients`, `/api/produits`, `/api/projects`, `/api/settings/*`, `/api/group/*`… |
| **Portail employé** | `employee` | `/api/employee/*` |

S'y ajoutent :

- des routes **publiques** (inscription, tarifs, statut plateforme, paiement d'une facture par lien) ;
- des routes **internes serveur à serveur** (pont Quitus, webhook de paiement KPPAY), protégées par
  secret partagé ou signature HMAC, sans session utilisateur.

Domaines fonctionnels couverts : RH (employés, congés, paie, présences, évaluations, offres
d'emploi, départements, documents), impôts sur la paie, CRM (clients, groupes clients, tickets),
facturation (factures, encaissements, relances, notes de crédit, abonnements, codes promo),
produits et stocks (catégories, entrepôts, mouvements), projets (tâches, messagerie), administration
(contrats, agenda), finance (lecture Quitus), tableau de bord, notifications, paramètres.

**Stockage** : SQLite en local (`DATABASE_PATH`), PostgreSQL dès que `DATABASE_URL` est défini
(migrations appliquées au démarrage).

---

## 2. Environnements et URL de base

| Environnement | URL de base de l'API | Remarques |
|---|---|---|
| Local | `http://localhost:3002/api` | Port par défaut `PORT=3002` |
| Production | `https://<domaine-api>/api` | HTTPS obligatoire (cookie `Secure`) |

Toutes les routes commencent par `/api`. Dans la suite, les chemins sont donnés **complets**
(ex. `/api/rh/employes`).

### Documentation interactive

Actives par défaut **hors production** (ou si `ENABLE_API_DOCS=true`) :

| URL | Contenu |
|---|---|
| `GET /api/docs` | Swagger UI (filtrable, autorisation persistée) |
| `GET /api/openapi.json` | Spécification OpenAPI 3 brute (importable dans Postman, Insomnia, générateurs de SDK) |
| `GET /api/permissions/matrix` | Matrice rôles × modules × droits |
| `GET /api/health` | Sonde de santé : `{"status":"ok"}` (toujours active) |

> La spécification Swagger documente 164 opérations. Ce document couvre en plus les routes non
> annotées (stocks, encaissements, relances, abonnements, notes de crédit, agenda, contrats,
> messagerie projets, équipe, etc.).

---

## 3. Conventions d'échange

- **Format** : `Content-Type: application/json` en entrée comme en sortie (UTF-8).
- **Méthodes** : `GET` lecture, `POST` création ou action, `PATCH` modification partielle,
  `PUT` remplacement d'une configuration, `DELETE` suppression.
- **Identifiants** : entiers (`id`) sauf l'`id` utilisateur renvoyé par `/api/auth/*` (chaîne).
- **Suppression** : la plupart des entités métier (clients, produits, employés, entreprises,
  groupes clients) sont en **soft delete** : elles disparaissent des listes mais restent en base.
- **Dates** : ISO `AAAA-MM-JJ` pour les dates métier. Les factures acceptent aussi `JJ-MM-AAAA`.
  Les horodatages techniques (`createdAt`, `updatedAt`) sont au format SQL/ISO.
- **Montants** : souvent transmis en **chaîne** (ex. `"150000"`, `"12,5"`). Le serveur accepte la
  virgule ou le point comme séparateur décimal et ignore les espaces. Les montants calculés
  (`montantTtc`, `solde`…) sont renvoyés en nombre.
- **Devises** : codes ISO 4217 (`XOF`, `XAF`, `EUR`, `USD`…). Devise par défaut : `XOF`.
  Les devises sans décimales (`XOF`, `XAF`, `GNF`, `RWF`, `BIF`, `DJF`, `UGX`, `KMF`) sont arrondies
  à l'unité.
- **Libellés de statut en français** : `"Actif"`, `"En attente"`, `"Validé"`, `"Refusé"`,
  `"Payé"`, `"Brouillon"`… Respectez exactement la casse et les accents.
- **Fichiers** : envoyés **dans le JSON** sous forme de *data URL* base64
  (`"data:application/pdf;base64,JVBERi0..."`). Il n'y a pas d'upload `multipart/form-data`.
- **Pagination** : **aucune**. Les listes renvoient l'ensemble des éléments de l'entreprise
  (seul `/api/admin/platform/activity` accepte `?limit=`). Filtrez côté client ou via les
  paramètres de requête quand ils existent.

---

## 4. Authentification et session

### 4.1 Principe

L'authentification repose sur un **JWT signé HS256** (`JWT_SECRET`), valable `JWT_EXPIRES_IN`
(8 h par défaut). Le jeton peut être présenté de deux manières, lues dans cet ordre :

1. **En-tête `Authorization: Bearer <jwt>`** — recommandé pour les intégrations serveur à serveur,
   les applications mobiles et les scripts.
2. **Cookie HttpOnly `gie_session`** (`Path=/api`, `SameSite=lax` par défaut, `Secure` en
   production) — utilisé par le frontend navigateur.

Il n'existe **pas de clé d'API** dédiée : une intégration utilise un **compte utilisateur** (voir
§13.1 « compte de service »).

### 4.2 Connexion — `POST /api/auth/login`

```http
POST /api/auth/login
Content-Type: application/json

{
  "email": "admin@mon-entreprise.com",
  "password": "MotDePasse!2026"
}
```

- `username` est accepté comme alias historique de `email` (doit être une adresse e-mail).
- Réponse `200` : pose le cookie `gie_session` via `Set-Cookie` et renvoie le profil :

```json
{
  "user": {
    "id": "12",
    "username": "admin",
    "email": "admin@mon-entreprise.com",
    "role": "company_admin",
    "fullName": "Awa Diallo",
    "status": "active",
    "mustChangePassword": false,
    "companyId": 4,
    "companyType": "standalone",
    "companyName": "Mon Entreprise SARL",
    "modules": ["rh", "crm", "factures", "produits", "projets", "statistiques", "administrations"],
    "hasGroupView": false,
    "withQuitus": false,
    "quitusSocieteId": null
  },
  "token": "eyJhbGciOiJIUzI1NiIs..."
}
```

> ⚠️ **Le champ `token` n'est présent que hors production** (`AUTH_TOKEN_IN_BODY`, désactivé de
> force quand `NODE_ENV=production`). En production, **la valeur du cookie `gie_session` est le
> JWT lui-même** : un client serveur lit l'en-tête `Set-Cookie`, extrait la valeur de
> `gie_session=` et la réutilise en `Authorization: Bearer`. Voir les exemples du §14.

Champs supplémentaires selon le rôle :

| Champ | Présent pour | Description |
|---|---|---|
| `employeeId` | `employee` | Fiche employé liée au compte |
| `parentId`, `parentCompanyName` | filiales | Entreprise parente |
| `permissions` | staff GIE | Droits par section du portail admin (`none` / `read` / `write`) |
| `companyRole`, `companyPermissions`, `companyActions` | `company_user` | Rôle d'entreprise et droits détaillés |
| `impersonation` | session « connecté en tant que » | `{ readOnly: true, byId, byName, byEmail }` |

Erreurs : `400` (champs manquants / e-mail invalide), `401` (identifiants incorrects ou
`code: "ACCOUNT_NOT_FOUND"`), `403` (compte désactivé, entreprise suspendue), `429` (trop
d'échecs).

### 4.3 Contenu du JWT

```json
{
  "sub": "12",
  "username": "admin",
  "role": "company_admin",
  "companyId": 4,
  "employeeId": null,
  "companyType": "standalone",
  "parentId": null,
  "tv": 3,
  "iat": 1798000000,
  "exp": 1798028800
}
```

`tv` (*token version*) permet la **révocation** : le jeton est refusé (`401`) si le compte est
désactivé, supprimé, si l'entreprise est supprimée, ou si le mot de passe a été changé depuis
l'émission. Ne mettez donc pas le JWT en cache au-delà de sa durée de vie et gérez le `401`
par une reconnexion.

### 4.4 Autres routes d'authentification

| Méthode | Route | Auth | Usage |
|---|---|---|---|
| GET | `/api/auth/me` | Oui | Profil de la session courante (`{ user }`) |
| POST | `/api/auth/logout` | Non | Supprime le cookie (le JWT Bearer reste valide jusqu'à expiration) |
| POST | `/api/auth/change-password` | Oui | `{ currentPassword, newPassword, confirmPassword }` — renouvelle la session et révoque les autres |
| POST | `/api/auth/set-password` | Non | Définir le mot de passe depuis le lien d'invitation : `{ token, newPassword, confirmPassword }` |
| POST | `/api/auth/forgot-password` | Non | `{ email }` — envoie un code à 4 chiffres (réponse identique que le compte existe ou non) |
| POST | `/api/auth/forgot-password/verify-code` | Non | `{ email, code }` → jeton de réinitialisation |
| POST | `/api/auth/forgot-password/check-token` | Non | `{ token }` — vérifie un jeton de réinitialisation |
| POST | `/api/auth/forgot-password/reset` | Non | `{ token, newPassword, confirmPassword }` |
| POST | `/api/auth/change-email` | Oui | `{ currentPassword, newEmail, confirmEmail }` — lien de confirmation envoyé |
| POST | `/api/auth/confirm-email` | Non | `{ token }` — applique le changement, révoque les sessions |
| GET / POST | `/api/auth/confirm-admin-email` | Non | Confirmation du nouvel e-mail d'un admin de filiale (`?token=` / `{ token, newPassword, confirmPassword }`) |
| POST | `/api/auth/impersonate/companies/:companyId` | Oui (admin siège/mère) | Session **lecture seule** d'1 h sur l'admin d'une filiale |
| POST | `/api/auth/impersonate/stop` | Oui | Retour au compte d'origine |
| POST | `/api/auth/login-email` | Non | Connexion sans mot de passe — **dev uniquement** (`ENABLE_LOGIN_EMAIL=true`, `404` en production) |

### 4.5 Mot de passe temporaire

Un compte créé par un administrateur a `mustChangePassword: true`. Tant que le mot de passe n'est
pas changé, **toutes les routes** répondent :

```json
HTTP 403
{ "code": "PASSWORD_CHANGE_REQUIRED", "message": "Vous devez changer votre mot de passe avant de continuer" }
```

sauf `/api/auth/me`, `/api/auth/change-password` et `/api/auth/logout`. Un compte de service
doit donc être « activé » (mot de passe changé une fois) avant d'être utilisé par une intégration.

Politique de mot de passe : si l'option plateforme `requireStrongPasswords` est active (défaut),
le serveur exige un mot de passe robuste et différent de l'identifiant / e-mail.

---

## 5. Protection CSRF et CORS

### CSRF

Toute requête **non sûre** (`POST`, `PUT`, `PATCH`, `DELETE`) authentifiée **par cookie** doit
porter l'en-tête :

```http
X-Requested-With: XMLHttpRequest
```

Sinon : `403 { "message": "Requête refusée (protection CSRF)" }`.
Les requêtes authentifiées par **Bearer** ne sont pas concernées.

### CORS

Seules les origines listées dans `CORS_ORIGIN` (séparées par des virgules) peuvent appeler l'API
depuis un navigateur, avec `credentials: true`. Pour une application web tierce :

1. ajoutez son origine exacte (`https://app.partenaire.com`) dans `CORS_ORIGIN` ;
2. si l'application est sur un **site différent** de l'API, le cookie doit être
   `COOKIE_SAMESITE=none` (+ HTTPS) — ou mieux, utilisez un backend intermédiaire qui appelle
   l'API en Bearer.

Les appels serveur à serveur ne sont pas soumis à CORS.

---

## 6. Multi-entreprise : groupe, siège, filiales

Une entreprise peut être `standalone`, `holding` (siège), `mother` (entreprise mère) ou
`subsidiary` (filiale). Par défaut, chaque requête porte sur **l'entreprise du compte connecté**.

Un administrateur de siège / d'entreprise mère (et le staff GIE) peut cibler une autre entité de
son périmètre avec :

```http
X-Company-Id: 27
```

ou le paramètre de requête `?companyId=27`.

- Si l'entité n'appartient pas au périmètre : `403 "Accès refusé à cette entreprise (scope x-company-id / companyId)"` — jamais de repli silencieux.
- Valeur non numérique : `400`.
- Staff GIE : sans `X-Company-Id`, les routes scopées répondent `400 "Entreprise non identifiée"`.

En-têtes optionnels du tableau de bord (`/api/dashboard/resume`) :
`X-Scope-Countries: SN,CI` (filtre par pays) et `X-Mother-Id: 12` (vue d'une entreprise mère).

---

## 7. Rôles, modules et permissions

### 7.1 Rôles

| Rôle | Portail | Description |
|---|---|---|
| `super_admin` | Admin GIE | Accès complet, actions critiques |
| `gie_support` | Admin GIE | Accès complet (Support / IT) |
| `gie_finance` | Admin GIE | Finances en écriture, le reste en lecture |
| `gie_ops` | Admin GIE | Entreprises, comptes, modules, journal en écriture |
| `company_admin` (alias `admin`) | Entreprise | Administrateur de l'entreprise cliente |
| `rh_manager` | Entreprise | Responsable RH |
| `company_user` | Entreprise | Gestionnaire aux droits définis par un **rôle d'entreprise** |
| `employee` | Employé | Collaborateur (portail self-service) |

### 7.2 Modules d'entreprise

`rh`, `crm`, `factures`, `produits`, `projets`, `finances`, `statistiques`, `administrations`
(+ `parametres` pour les droits). Un module doit être **activé** pour l'entreprise
(`403 "Module non activé pour cette entreprise"`). `finances` exige l'offre **GIE + Quitus**
(`403 "Module réservé à l'offre GIE + Quitus"`).

### 7.3 Droits d'un `company_user`

Chaque module reçoit `none`, `read` (GET autorisés) ou `write` (toutes méthodes). Actions RH
sensibles accordées individuellement :

| Action | Effet |
|---|---|
| `salaires_voir` | Accès à la paie, aux impôts, et aux données financières des fiches employés |
| `paie_valider` | Changer le statut d'un bulletin |
| `employes_supprimer` | Supprimer un employé |

`company_admin` et `rh_manager` disposent de toutes ces actions.
Réponses type : `403 "Votre rôle ne donne pas accès à ce module"`,
`"Votre rôle ne permet pas de modifier ce module"`, `"Votre rôle ne permet pas cette action"`.

### 7.4 Session « connecté en tant que »

En consultation (impersonation), toute écriture renvoie
`403 { "code": "IMPERSONATION_READ_ONLY" }`.

---

## 8. Limites (débit, taille, maintenance)

### Limites de débit (production)

| Périmètre | Limite | Fenêtre |
|---|---|---|
| Global API, par IP | 2 000 requêtes (`API_RATE_LIMIT_MAX`) | 1 min |
| Échecs de login, par IP + e-mail | 3 (`LOGIN_RATE_LIMIT_MAX`) | 15 min |
| Échecs de login, par IP | 15 | 15 min |
| Changement de mot de passe (échecs) | 5 par compte | 15 min |
| Mot de passe oublié | 15 par IP | 15 min |
| Formulaires publics (`/api/public/applications`) | 10 par IP | 1 h |

Hors production, ces limites sont très relâchées. En-têtes de réponse au format
`RateLimit` (draft-8). Dépassement : `429` avec un `message`. **Les connexions réussies ne
comptent pas** : réutilisez le jeton au lieu de vous reconnecter à chaque appel.

### Taille des requêtes

- **3 Mo** par défaut ;
- **40 Mo** sur les routes recevant des fichiers base64 : `/api/contrats`, `/api/rh/documents`,
  `/api/rh/employes`, `/api/rh/conges`, `/api/employee/conges`, `/api/clients`,
  `/api/client-groups`, `/api/settings/entreprise/profile`, `/api/group/subsidiaries`,
  `/api/admin/companies`, `/api/admin/companies/:id/factures-recues/import`.

Dépassement : `413 "Requête trop volumineuse (fichier trop lourd ?)"`.

### Mode maintenance

Quand il est activé par le staff GIE, les routes entreprise et employé répondent
`503 { "code": "MAINTENANCE", "message": "..." }`. Restent disponibles : `/api/health`,
`/api/auth/*`, `/api/public/platform-status`, `/api/public/paiement/*`, `/api/internal/*`,
`/api/admin/platform/*`. Consultez `GET /api/public/platform-status` avant un traitement de masse.

---

## 9. Erreurs et codes de statut

Format uniforme :

```json
{ "message": "Description lisible en français", "code": "CODE_OPTIONNEL" }
```

| Statut | Signification |
|---|---|
| `200` / `201` | Succès / ressource créée |
| `400` | Requête invalide (champ manquant, format, JSON mal formé : `"Corps de requête JSON invalide"`) |
| `401` | Pas de jeton, jeton expiré ou révoqué (`"Authentification requise"`, `"Session invalide ou expirée"`) |
| `403` | Droits insuffisants, module inactif, CSRF, mot de passe à changer, lecture seule |
| `404` | Ressource ou route introuvable (`"Route introuvable"`) |
| `409` | Conflit métier (numéro déjà utilisé, facture émise non modifiable, doublon…) |
| `413` | Corps trop volumineux |
| `429` | Trop de requêtes |
| `503` | Maintenance, ou intégration non configurée (webhook, ingest) |
| `5xx` | Erreur serveur. En production : message générique + `errorId` à transmettre au support (le détail est dans les logs serveur) |

Codes métier rencontrés : `PASSWORD_CHANGE_REQUIRED`, `IMPERSONATION_READ_ONLY`,
`ACCOUNT_NOT_FOUND`, `MAINTENANCE`, `INVALID_CURRENT_PASSWORD`, `INVALID_SETUP_TOKEN`,
`SETUP_TOKEN_USED`, `EMPLOYEE_QUOTA_EXCEEDED`.

---

## 10. Référence des endpoints

Légende de la colonne **Accès** :

- **Public** : aucune authentification ;
- **Secret** : secret partagé ou signature (serveur à serveur) ;
- **Connecté** : tout utilisateur authentifié ;
- **Entreprise** : `company_admin`, `rh_manager`, `company_user` (+ droit sur le module) ;
- **Gestionnaire** : `company_admin` ou `company_user` avec droit d'écriture (pas `rh_manager`) ;
- **Admin ent.** : `company_admin` uniquement ;
- **Admin siège** : `company_admin` d'un siège ou d'une entreprise mère ;
- **Employé** : rôle `employee` ;
- **Staff GIE** : rôles plateforme ; **SA** : `super_admin` ou `gie_support`.

### 10.1 Santé, documentation, référentiels

| Méthode | Route | Accès | Description |
|---|---|---|---|
| GET | `/api/health` | Public | Santé de l'API |
| GET | `/api/openapi.json` | Public (hors prod) | Spécification OpenAPI |
| GET | `/api/docs` | Public (hors prod) | Swagger UI |
| GET | `/api/permissions/matrix` | Public (hors prod) | Matrice des permissions |
| GET | `/api/exchange-rates` | Connecté | Taux de change du jour (base EUR ; repli XOF/XAF = 655,957) |

### 10.2 Routes publiques

| Méthode | Route | Description |
|---|---|---|
| GET | `/api/public/platform-status` | Inscription ouverte, mode maintenance |
| GET | `/api/public/pricing-plans` | Offres publiées (page tarifs) |
| POST | `/api/public/applications` | Demande d'inscription ou de démo (voir §11.7) |
| GET | `/api/public/paiement/:token` | État public d'une facture à payer (`?session=` après retour passerelle) |
| POST | `/api/public/paiement/:token/session` | Ouvre une session de paiement hébergé (KPPAY) |
| POST | `/api/public/paiement/:token/confirmer` | `{ reference }` : déclare un paiement à valider ; `{ sessionId }` : lit l'état après retour passerelle |
| POST | `/api/public/paiement/webhook/kppay` | Webhook passerelle (signature HMAC, voir §12.1) |

### 10.3 Authentification

Voir §4.4.

### 10.4 Tableau de bord et notifications

| Méthode | Route | Accès | Description |
|---|---|---|---|
| GET | `/api/dashboard/stats` | Entreprise | Statistiques générales |
| GET | `/api/dashboard/resume` | Entreprise | Cartes, graphiques, points à traiter (`X-Scope-Countries`, `X-Mother-Id`) |
| GET | `/api/notifications` | Connecté | Mes notifications |
| PATCH | `/api/notifications/read-all` | Connecté | Tout marquer comme lu |
| PATCH | `/api/notifications/:id/read` | Connecté | Marquer une notification comme lue |

### 10.5 RH — Employés

Module `rh`.

| Méthode | Route | Accès | Description |
|---|---|---|---|
| GET | `/api/rh/employes` | Entreprise | Liste des employés |
| POST | `/api/rh/employes` | Gestionnaire | Créer un employé + son compte portail (voir §11.2) |
| GET | `/api/rh/employes/quota` | Entreprise | Utilisation du quota d'employés (groupe entier) |
| POST | `/api/rh/employes/quota/upgrade-request` | Entreprise | `{ message }` — demander une hausse de plafond |
| GET | `/api/rh/employes/:id` | Entreprise | Détail |
| PATCH | `/api/rh/employes/:id` | Entreprise | Modifier |
| DELETE | `/api/rh/employes/:id` | Entreprise + `employes_supprimer` | Soft delete |

Sans l'action `salaires_voir`, les données financières sont retirées des réponses et ignorées en
écriture.

### 10.6 RH — Congés

| Méthode | Route | Accès | Description |
|---|---|---|---|
| GET | `/api/rh/conges` | Entreprise | Demandes (`?statut=`, `?employeId=`, `?annee=`) |
| POST | `/api/rh/conges` | Entreprise | Saisie RH d'une demande (schéma `CongeInput`) |
| GET | `/api/rh/conges/types` | Entreprise | Types de congés actifs |
| GET | `/api/rh/conges/soldes` | Entreprise | Soldes d'un employé par type (`?employeId=&annee=`) |
| GET | `/api/rh/conges/:id` | Entreprise | Détail |
| PATCH | `/api/rh/conges/:id/statut` | Entreprise | `{ statut: "Validé"\|"Refusé"\|"En attente", commentaireRh?, deduireCongeAnnuel? }` |

### 10.7 RH — Paie et impôts

Module `rh` + action `salaires_voir`.

| Méthode | Route | Accès | Description |
|---|---|---|---|
| GET | `/api/rh/paie` | Entreprise | Bulletins (`?mois=&annee=&employeId=&departement=&statut=`) |
| POST | `/api/rh/paie/generate` | Gestionnaire | `{ mois, annee }` — générer les bulletins du mois |
| POST | `/api/rh/paie/auto-generate` | Entreprise | Génération automatique si l'échéance est atteinte |
| POST | `/api/rh/paie/recalculate` | Gestionnaire | `{ mois?, annee?, employeId? }` — recalcul |
| GET | `/api/rh/paie/:id` | Entreprise | Détail d'un bulletin |
| PATCH | `/api/rh/paie/:id/statut` | `paie_valider` | `{ statut }` |
| GET | `/api/impots/paie` | Entreprise | Charges patronales et retenues salariales (`?annee=`) |

### 10.8 RH — Départements, offres, présences, évaluations

Même schéma CRUD pour les quatre ressources (module `rh`) :

| Méthode | Route | Accès |
|---|---|---|
| GET | `/api/rh/{ressource}` | Entreprise |
| POST | `/api/rh/{ressource}` | Gestionnaire |
| GET | `/api/rh/{ressource}/:id` | Entreprise |
| PATCH | `/api/rh/{ressource}/:id` | Entreprise |
| DELETE | `/api/rh/{ressource}/:id` | Gestionnaire |

`{ressource}` ∈ `departements`, `offres`, `presences`, `evaluations`. Champs principaux :

| Ressource | Champs |
|---|---|
| `departements` | `nom`, `code`, `description`, `responsableId`, `responsableName`, `budgetAnnuel`, `statut`, `dateCreation` |
| `offres` | `reference`, `titrePoste`, `departement`, `typeContrat`, `lieu`, `ville`, `pays`, `teletravail`, `description`, `missions`, `competences`, `exigences`, `avantages`, `responsableRecrutement`, `datePublication`, `dateExpiration`, `statut`, `nbCandidats` |
| `presences` | `employeId`, `fullName`, `departement`, `date`, `heureEntree`, `heureSortie`, `heuresTravaillees`, `statut`, `statutEmploye`, `validationRh` |
| `evaluations` | `employeId`, `employe`, `departement`, `manager`, `campagne`, `dateEvaluation`, `scoreGlobal`, `commentaires`, `statut` |

### 10.9 RH — Documents (GED)

Modules `rh` ou `administrations`.

| Méthode | Route | Description |
|---|---|---|
| GET | `/api/rh/documents/dossiers` | Dossiers (`?parentId=`, `?tous=1`) |
| POST | `/api/rh/documents/dossiers/new` | `{ nom, parentId? }` |
| GET | `/api/rh/documents/dossiers/:id` | Détail |
| PATCH | `/api/rh/documents/dossiers/:id` | Renommer `{ nom }` |
| DELETE | `/api/rh/documents/dossiers/:id` | Supprimer le dossier et ses fichiers |
| POST | `/api/rh/documents/dossiers/:id/archiver` | Archiver |
| POST | `/api/rh/documents/dossiers/:id/move` | `{ targetId }` — déplacer le contenu puis supprimer la source |
| GET | `/api/rh/documents/dossiers/:id/fichiers` | Fichiers du dossier |
| POST | `/api/rh/documents/dossiers/:id/fichiers/new` | `{ fichiers: [{ nom, type, taille, data: "data:..." }] }` |
| POST | `/api/rh/documents/dossiers/:id/fichiers/archiver` | `{ ids: [...] }` |
| POST | `/api/rh/documents/dossiers/:id/fichiers/deplacer` | `{ ids: [...], dossierId }` |
| PATCH | `/api/rh/documents/dossiers/:id/fichiers/:fichierId` | Renommer `{ nom }` |
| DELETE | `/api/rh/documents/dossiers/:id/fichiers/:fichierId` | Supprimer |

### 10.10 CRM

Module `crm`.

| Méthode | Route | Accès | Description |
|---|---|---|---|
| GET | `/api/clients` | Entreprise | Liste des clients |
| POST | `/api/clients` | Gestionnaire | Créer (voir §11.3) |
| POST | `/api/clients/batch` | Gestionnaire | `{ clients: [...] }` — import en masse |
| GET | `/api/clients/:id` | Entreprise | Détail |
| PATCH | `/api/clients/:id` | Gestionnaire | Modifier |
| DELETE | `/api/clients/:id` | Gestionnaire | Soft delete |
| GET | `/api/client-groups` | Entreprise | Groupes clients (avec effectif) |
| POST | `/api/client-groups` | Gestionnaire | `{ name, slug?, status?, documents? }` |
| GET | `/api/client-groups/:id` | Entreprise | Détail |
| PATCH | `/api/client-groups/:id` | Gestionnaire | Modifier |
| DELETE | `/api/client-groups/:id` | Gestionnaire | Soft delete |
| POST | `/api/client-groups/:id/members` | Gestionnaire | `{ clientIds: [1, 2] }` |
| DELETE | `/api/client-groups/:id/members/:clientId` | Entreprise | Retirer un membre |
| GET | `/api/entrepots` | Entreprise | Entrepôts actifs (lecture, pour rattacher un client) |
| GET | `/api/support-tickets` | Entreprise | Tickets d'assistance |
| POST | `/api/support-tickets` | Gestionnaire | `{ subject, description, clientId?, clientName?, priority?, status?, assignee? }` |
| GET | `/api/support-tickets/:id` | Entreprise | Détail |
| PATCH | `/api/support-tickets/:id` | Gestionnaire | Modifier |
| DELETE | `/api/support-tickets/:id` | Gestionnaire | Supprimer |

`/api/tickets-assistance/*` est un **alias** strict de `/api/support-tickets/*`.

### 10.11 Facturation

Module `factures`.

| Méthode | Route | Accès | Description |
|---|---|---|---|
| GET | `/api/factures` | Entreprise | Liste (avec solde, retard) |
| POST | `/api/factures` | Gestionnaire | Créer (voir §11.4) |
| GET | `/api/factures/:id` | Entreprise | Détail avec lignes |
| PATCH | `/api/factures/:id` | Entreprise (écriture) | Modifier (une facture émise n'accepte plus de changement de client, lignes, devise, rabais → `409`) |
| DELETE | `/api/factures/:id` | Gestionnaire | Supprimer |
| POST | `/api/factures/:id/encaissements` | Gestionnaire | Enregistrer un paiement `{ montant, reference, mode?, provider? }` |
| GET | `/api/factures/:id/encaissements` | Entreprise | Historique des paiements |
| POST | `/api/factures/:id/encaissements/:encaissementId/valider` | Gestionnaire | Valider un paiement déclaré / en session |
| POST | `/api/factures/:id/encaissements/:encaissementId/rejeter` | Gestionnaire | Rejeter |
| POST | `/api/factures/:id/lien-paiement` | Entreprise | Envoyer le lien de paiement par e-mail `{ to, clientName?, message? }` |
| GET | `/api/factures/:id/relances` | Entreprise | Historique des relances |
| POST | `/api/factures/:id/relances` | Entreprise | Relancer le client `{ to?, message?, canal? }` |
| POST | `/api/factures/relancer-retards` | Gestionnaire | Relancer toutes les factures en retard `{ message? }` |
| GET | `/api/factures/notes-credit` | Entreprise | Notes de crédit (avoirs) |
| GET | `/api/factures/notes-credit/suivant` | Entreprise | Prochain numéro |
| POST | `/api/factures/notes-credit` | Gestionnaire | `{ factureId, motif, date?, lignes: [...] }` |
| GET / PATCH | `/api/factures/notes-credit/:id` | Entreprise | Détail / modifier |
| DELETE | `/api/factures/notes-credit/:id` | Gestionnaire | Supprimer |
| GET | `/api/factures/abonnements` | Entreprise | Abonnements (facturation récurrente) |
| POST | `/api/factures/abonnements` | Gestionnaire | `{ clientId\|clientName, libelle, montant, devise, tva, periodicite, dateDebut, statut }` |
| POST | `/api/factures/abonnements/generer-echeances` | Entreprise | Émettre les factures dont l'échéance est atteinte |
| POST | `/api/factures/abonnements/:id/emettre` | Gestionnaire | Émettre la facture de l'échéance courante |
| GET / PATCH | `/api/factures/abonnements/:id` | Entreprise | Détail / modifier |
| DELETE | `/api/factures/abonnements/:id` | Gestionnaire | Supprimer |
| GET | `/api/factures/codes-promo` | Entreprise | Codes promo |
| POST | `/api/factures/codes-promo` | Gestionnaire | `{ code, type, valeur, cible?, minAchat?, utilisationsMax?, expireAt?, statut?, description? }` |
| POST | `/api/factures/codes-promo/verifier` | Entreprise | `{ code, montantBrut, baseBrut? }` → remise applicable |
| GET / PATCH | `/api/factures/codes-promo/:id` | Entreprise | Détail / modifier |
| DELETE | `/api/factures/codes-promo/:id` | Gestionnaire | Supprimer |

Statuts de facture : `Brouillon`, `En attente`, `Partiellement payée`, `Payé`, `Créditée`,
`Refusée` (annulée). Statuts d'encaissement : `en_attente`, `déclaré`, `confirmé`, `échoué`,
`rejeté`, `annulé`, `litige`.

### 10.12 Produits et stocks

Module `produits` (lecture ouverte au staff, écriture selon droits).

| Méthode | Route | Description |
|---|---|---|
| GET | `/api/produits` | Catalogue (`?q=`, `?status=Actif\|Inactif`, `?category=`) |
| POST | `/api/produits` | Créer (voir §11.5) |
| POST | `/api/produits/batch` | `{ produits: [...] }` — import en masse |
| GET / PATCH / DELETE | `/api/produits/:id` | Détail / modifier / soft delete |
| GET | `/api/produits/categories` | Catégories |
| POST | `/api/produits/categories` | `{ nom, description?, parentId? }` |
| GET / PATCH / DELETE | `/api/produits/categories/:id` | Détail / modifier / supprimer |
| GET | `/api/produits/entrepots` | Entrepôts |
| POST | `/api/produits/entrepots` | `{ nom, localisation?, capacite?, responsable? }` |
| GET / PATCH / DELETE | `/api/produits/entrepots/:id` | Détail / modifier / supprimer |
| GET | `/api/produits/entrepots/:id/stock` | Stock par produit dans l'entrepôt |
| PUT | `/api/produits/entrepots/:id/stock` | `{ produitId, quantite }` — fixer le stock |
| POST | `/api/produits/entrepots/:id/stock/rattacher` | `{ productId }` — rattacher le stock non affecté |
| GET | `/api/produits/mouvements` | Mouvements de stock |
| POST | `/api/produits/mouvements` | `{ productId, movementType, quantity, fromWarehouseId?, toWarehouseId?, movedAt? }` |
| PATCH / DELETE | `/api/produits/mouvements/:id` | Modifier / supprimer |

### 10.13 Projets

Module `projets`. `/api/projets/*` est un **alias** de `/api/projects/*`.

| Méthode | Route | Description |
|---|---|---|
| GET | `/api/projects` | Liste |
| POST | `/api/projects` | `{ name, description?, status?, priority?, startDate?, endDate?, members?, tags?, coverUrl? }` |
| GET / PATCH / DELETE | `/api/projects/:id` | Détail (avec tâches) / modifier / supprimer |
| POST | `/api/projects/:id/tasks` | `{ title, columnKey?, desc?, checklist?, deadline?, members? }` |
| PATCH / DELETE | `/api/projects/:projectId/tasks/:taskId` | Modifier / supprimer une tâche |
| GET | `/api/projects/:id/messages` | Messages du projet (`?after=<id>` pour l'incrémental) |
| POST | `/api/projects/:id/messages` | `{ text }` |
| POST | `/api/projects/:id/messages/read` | `{ upToId }` |
| GET | `/api/projects/inbox/threads` | Fils de discussion |
| GET | `/api/projects/activity/unread` | Activité non lue |
| POST | `/api/projects/:id/activity/read` | Marquer l'activité comme lue |

### 10.14 Administration (contrats, agenda)

Module `administrations`.

| Méthode | Route | Accès | Description |
|---|---|---|---|
| GET | `/api/contrats` | Entreprise | Contrats |
| POST | `/api/contrats` | Gestionnaire | `{ reference, type, societe, pays, montant, devise, signeLe, expireLe, responsable, statut, notes, details, fichier? }` |
| GET | `/api/contrats/:id` | Entreprise | Détail |
| GET | `/api/contrats/:id/fichier` | Entreprise | Fichier joint (data URL) |
| PATCH | `/api/contrats/:id` | Gestionnaire | Modifier (`retirerFichier: true` pour supprimer le fichier) |
| DELETE | `/api/contrats/:id` | Gestionnaire | Supprimer |
| GET | `/api/agenda` | Entreprise | Événements |
| GET | `/api/agenda/personnes` | Entreprise | Participants possibles |
| POST | `/api/agenda` | Entreprise | `{ titre, date, heureDebut, heureFin, touteJournee?, lieu?, categorie?, participants?, description?, repeatDays? }` |
| PATCH / DELETE | `/api/agenda/:id` | Entreprise | Modifier / supprimer |

### 10.15 Finance et Quitus (lecture seule)

Offre GIE + Quitus requise.

| Méthode | Route | Description |
|---|---|---|
| GET | `/api/finances/lien` | Société Quitus liée |
| GET | `/api/finances/resume` | Résumé comptable (`?societeId=`) |
| GET | `/api/finances/tiers` | Clients / fournisseurs et soldes |
| GET | `/api/quitus/societes` | Société Quitus liée à l'entreprise |
| GET | `/api/quitus/societes/:id/exercices` | Exercices comptables |
| GET | `/api/quitus/societes/:id/resume-gie` | Résumé comptable (`?exerciceId=`) |
| GET | `/api/quitus/societes/:id/resume-gie-tiers` | Tiers et soldes |

### 10.16 Paramètres d'entreprise

Lecture ouverte au staff de l'entreprise ; écriture selon le rôle.

| Méthode | Route | Accès | Description |
|---|---|---|---|
| GET | `/api/settings/entreprise` | Entreprise | Paramètres RH (préfixe matricule…) |
| PUT | `/api/settings/entreprise` | Entreprise | Préfixe matricule (nom réservé au super-admin) |
| GET | `/api/settings/entreprise/suggest-prefix` | Entreprise | Suggestion de préfixe (`?companyName=`) |
| PUT | `/api/settings/entreprise/profile` | Entreprise | Profil (adresse, contacts, logo data URL…) |
| GET | `/api/settings/entreprise/documents/:docKey` | Entreprise | Document KYC |
| GET | `/api/settings/entreprise/locations` | Entreprise | Implantations / pays |
| POST | `/api/settings/entreprise/employee-count-request` | Admin ent. | `{ employeeCount, message? }` |
| GET | `/api/settings/entreprise/quitus` | Entreprise | Offre Quitus et société liée |
| POST | `/api/settings/entreprise/quitus/sync-modules` | Entreprise | Synchroniser les modules liés à Quitus |
| PUT / DELETE | `/api/settings/entreprise/quitus` | — | Toujours refusé (lien géré par Quitus) |
| GET | `/api/settings/entreprise/module-requests` | Entreprise | Demandes d'activation de modules |
| POST | `/api/settings/entreprise/module-requests` | Admin ent. | `{ modules: ["crm"], message? }` |
| GET / POST | `/api/settings/entreprise/types-conges` | Entreprise | Types de congés |
| PUT / DELETE | `/api/settings/entreprise/types-conges/:id` | Entreprise | Modifier / supprimer (si jamais utilisé) |
| GET / PUT | `/api/settings/fiscal` | Entreprise | Configuration fiscale (taxes, cotisations, mentions) |
| GET / PUT | `/api/settings/apparence` | Entreprise | Couleurs `{ plateforme, documents }` (`#RRGGBB` ou `null` = origine) |
| GET / PUT | `/api/settings/paiement` | Entreprise | Modes de paiement, comptes bancaires, conditions |
| GET | `/api/settings/roles` | Admin ent. | Rôles d'entreprise |
| POST | `/api/settings/roles` | Admin ent. | Créer un rôle (permissions par module + actions) |
| PUT / DELETE | `/api/settings/roles/:id` | Admin ent. | Modifier / supprimer |
| POST | `/api/settings/roles/permissions` | Admin ent. | Créer une permission personnalisée |
| DELETE | `/api/settings/roles/permissions/:id` | Admin ent. | Supprimer une permission personnalisée |
| GET | `/api/settings/users` | Admin ent. | Gestionnaires (`company_user`) |
| POST | `/api/settings/users` | Admin ent. | Créer un gestionnaire (mot de passe temporaire) |
| PATCH | `/api/settings/users/:id` | Admin ent. | Modifier (rôle, nom…) |
| PATCH | `/api/settings/users/:id/status` | Admin ent. | `{ status: "active"\|"disabled" }` |
| POST | `/api/settings/users/:id/reset-password` | Admin ent. | Réinitialiser le mot de passe |
| DELETE | `/api/settings/users/:id` | Admin ent. | Supprimer |
| GET | `/api/paiement/kppay` | Connecté | Configuration publique de la passerelle KPPAY |

### 10.17 Groupe (siège / entreprise mère)

Accès : **Admin siège**.

| Méthode | Route | Description |
|---|---|---|
| GET | `/api/group/overview` | Vue consolidée siège + filiales |
| GET | `/api/group/mothers` | Entreprises mères du groupe |
| GET | `/api/group/subsidiaries` | Filiales |
| POST | `/api/group/subsidiaries` | Créer une filiale (KYC en data URL, modules hérités) |
| GET | `/api/group/subsidiaries/:id` | Détail |
| PATCH | `/api/group/subsidiaries/:id` | Modifier |
| PATCH | `/api/group/subsidiaries/:id/status` | `{ status, reactiver? }` — activer / suspendre |
| PUT | `/api/group/subsidiaries/:id/modules` | `{ modules: [...] }` (plafonné par le siège) |
| POST | `/api/group/subsidiaries/:id/quitus-request` | Demander / relancer la création de la société Quitus |
| POST | `/api/group/subsidiaries/:id/resend-credentials` | Renvoyer l'e-mail d'accès de l'administrateur (mot de passe pas encore défini) |
| GET | `/api/group/subsidiaries/:id/deletion-impact` | Impact d'une suppression |
| DELETE | `/api/group/subsidiaries/:id` | Supprimer |
| POST | `/api/group/sync-subsidiaries` | Propager offre Quitus + modules |

### 10.18 Portail employé

Accès : **Employé** (le compte doit être lié à une fiche).

| Méthode | Route | Description |
|---|---|---|
| GET | `/api/employee/me` | Ma fiche |
| GET | `/api/employee/entreprise` | Informations employeur |
| GET | `/api/employee/bulletins` | Mes bulletins de paie |
| GET | `/api/employee/conges` | Mes demandes (`?statut=&annee=`) |
| POST | `/api/employee/conges` | Nouvelle demande `{ typeConge, dateDebut, dateFin, nbJours, motif?, demiJournee?, justificatif? }` |
| GET | `/api/employee/conges/types` | Types disponibles |
| GET | `/api/employee/conges/soldes` | Mes soldes (`?annee=`) |
| GET | `/api/employee/conges/:id` | Détail |
| DELETE | `/api/employee/conges/:id` | Annuler une demande en attente |
| GET | `/api/employee/notifications` | Mes notifications |
| PATCH | `/api/employee/notifications/read-all` | Tout marquer comme lu |
| PATCH | `/api/employee/notifications/:id/read` | Marquer comme lu |
| GET | `/api/employee/projets` | Projets dont je suis membre |
| GET | `/api/employee/projets/:id` | Détail (tâches) |
| PATCH | `/api/employee/projets/:id/tasks/:taskId` | Faire avancer une tâche (`columnKey`, `checklistIndex`, `done`) |
| GET / POST | `/api/employee/projets/:id/messages` | Messages (`?after=`) / envoyer `{ text }` |
| POST | `/api/employee/projets/:id/messages/read` | `{ upToId }` |
| GET | `/api/employee/projets/inbox/threads` | Fils de discussion |
| GET | `/api/employee/projets/activity/unread` | Activité non lue |
| POST | `/api/employee/projets/:id/activity/read` | Marquer l'activité comme lue |

### 10.19 Administration plateforme GIE

Accès : **Staff GIE** (lecture) ; **SA** pour les actions marquées.

| Méthode | Route | Accès | Description |
|---|---|---|---|
| GET | `/api/admin/companies` | Staff | Entreprises (`?companyType=&parentId=&topLevel=`) |
| POST | `/api/admin/companies` | SA | Créer une entreprise. Avec `withQuitus: true`, envoie aussi la demande d'approbation à Quitus (résultat dans `quitusDemande`) |
| GET | `/api/admin/companies/stats` | Staff | Statistiques plateforme |
| GET | `/api/admin/companies/quota-alerts` | Staff | Clients proches ou au-delà du plafond |
| GET | `/api/admin/companies/employee-count-requests` | Staff | Demandes de changement d'effectif |
| GET | `/api/admin/companies/:id` | Staff | Détail |
| PATCH | `/api/admin/companies/:id/status` | Staff | `{ status }` |
| PATCH | `/api/admin/companies/:id/name` | SA | `{ name }` |
| POST | `/api/admin/companies/:id/resend-credentials` | Staff | Renvoyer l'e-mail d'accès |
| PUT | `/api/admin/companies/:id/modules` | Staff | `{ modules }` |
| PUT | `/api/admin/companies/:id/quitus-offer` | SA | `{ withQuitus }`. À l'activation, envoie aussi la demande à Quitus (`quitusDemande`) |
| POST | `/api/admin/companies/:id/quitus-request` | SA | Envoyer ou renvoyer la demande de création de la société à Quitus (`409` si l'offre n'est pas active) |
| DELETE | `/api/admin/companies/:id` | SA | Soft delete |
| GET / PUT | `/api/admin/companies/:id/employee-usage` | Staff | Quota d'employés `{ quota }` |
| GET / PUT | `/api/admin/companies/:id/declared-headcount` | Staff (écriture : droit effectif) | Effectif déclaré `{ employeeCount }` |
| DELETE | `/api/admin/companies/:id/declared-headcount/request` | Staff | Refuser la demande |
| GET | `/api/admin/companies/:id/tva` | Staff | Contrôle TVA |
| POST | `/api/admin/companies/:id/factures-recues/import` | Staff (droit TVA) | `{ rows: [...] }` |
| GET | `/api/admin/companies/:id/factures-recues/:factureId/fichier` | Staff | Justificatif |
| DELETE | `/api/admin/companies/:id/factures-recues/:factureId` | Staff (droit TVA) | Supprimer |
| GET | `/api/admin/applications` | Staff | Dossiers d'inscription (`?status=&source=`) |
| GET | `/api/admin/applications/:id` | Staff | Détail |
| POST | `/api/admin/applications/:id/approve` | SA | `{ modules?, withQuitus?, note? }` — crée l'entreprise |
| POST | `/api/admin/applications/:id/reject` | SA | `{ reasons?, message? }` |
| POST | `/api/admin/applications/sync-from-quitus` | SA | Resynchroniser depuis Quitus |
| GET | `/api/admin/module-requests` | Staff | Demandes de modules (`?companyId=`) |
| POST | `/api/admin/module-requests/:id/approve` | SA | `{ note? }` |
| POST | `/api/admin/module-requests/:id/reject` | SA | `{ motif? }` |
| GET | `/api/admin/platform/accounts` | Staff | Comptes entreprises |
| GET | `/api/admin/platform/gie-users` | Staff | Staff plateforme |
| POST | `/api/admin/platform/gie-users` | SA | Créer un membre du staff |
| GET / PATCH / DELETE | `/api/admin/platform/gie-users/:id` | SA (lecture : Staff) | Détail / modifier / supprimer |
| PATCH | `/api/admin/platform/gie-users/:id/status` | SA | `{ status }` |
| GET | `/api/admin/platform/modules` | Staff | Vue d'ensemble des modules |
| PUT | `/api/admin/platform/modules/defaults` | SA | `{ modules }` par défaut |
| GET | `/api/admin/platform/activity` | Staff | Journal d'activité (`?limit=`) |
| GET / PUT | `/api/admin/platform/settings` | Staff / SA | Paramètres plateforme (maintenance, inscriptions, politique mots de passe…) |
| GET / PUT | `/api/admin/platform/kppay` | Staff / SA | Configuration KPPAY |
| GET / POST | `/api/admin/platform/pricing-plans` | Staff / SA | Offres tarifaires |
| PUT | `/api/admin/platform/pricing-plans/order` | SA | `{ ids: [...] }` |
| PUT / DELETE | `/api/admin/platform/pricing-plans/:id` | SA | Modifier, publier / supprimer |

### 10.20 Routes internes et démo

| Méthode | Route | Accès | Description |
|---|---|---|---|
| POST | `/api/internal/quitus/applications` | Secret | Créer une demande GIE depuis Quitus (voir §12.2) |
| GET | `/api/internal/quitus/email-disponible` | Secret | `?email=` → `{ email, disponible }` |
| POST | `/api/internal/quitus/companies/archive` | Secret | `{ quitusSocieteIds: [...], reason? }` |
| POST | `/api/internal/quitus/companies/link` | Secret | `{ gieCompanyId, quitusSocieteId, companyName?, countryCode?, remplacer? }` |
| POST | `/api/internal/quitus/companies/unlink` | Secret | `{ quitusSocieteId }` |
| POST | `/api/demo/reset` | Secret (`X-Demo-Reset-Secret`) | Reseed de la démo — **jamais monté en production** |

---

## 11. Modèles de données et exemples de payloads

### 11.1 Utilisateur (`user`)

Voir §4.2.

### 11.2 Employé

Création — `POST /api/rh/employes` (`fullName` et `formData.personnel.email` obligatoires ;
le **matricule est attribué par le serveur**, et un compte portail employé est créé) :

```json
{
  "fullName": "Jeanne Dubois",
  "poste": "UX Designer",
  "departement": "Marketing",
  "contrat": "CDI",
  "statut": "Actif",
  "avatarUrl": null,
  "formData": {
    "personnel": {
      "email": "jeanne.dubois@mon-entreprise.com",
      "telephone": "+221 77 000 00 00",
      "dateNaissance": "1992-04-18"
    },
    "professionnel": {
      "dateEmbauche": "2026-01-05"
    },
    "financier": {
      "salaireBase": "650000"
    }
  }
}
```

Réponse `201` : `{ "employe": { ...Employe }, "accountCredentials": {...}, "quota": {...} }`.
Erreurs : `400` (nom / e-mail manquant), `403` avec `code: "EMPLOYEE_QUOTA_EXCEEDED"`
(+ `quota`, `hardLimit`) si le **quota d'employés** est dépassé. Dans la marge de tolérance, la
création réussit et `quota` contient un avertissement.

Objet `Employe` :

```json
{
  "id": 2,
  "matricule": "EMP-321876",
  "fullName": "Jeanne Dubois",
  "poste": "UX Designer",
  "departement": "Marketing",
  "contrat": "CDI",
  "statut": "Actif",
  "avatarUrl": null,
  "formData": { "personnel": { "...": "..." }, "professionnel": { "...": "..." } }
}
```

### 11.3 Client (CRM)

```json
{
  "nom": "Société Alpha",
  "adresse": "12 avenue Bourguiba, Dakar",
  "telephone": "+221 33 800 00 00",
  "email": "compta@alpha.sn",
  "entrepotId": "3",
  "avatarUrl": null,
  "crmExtended": { "secteur": "BTP", "ninea": "0012345 2G3" }
}
```

Alias acceptés : `address`, `phone`/`tel`, `mail`, `entrepot_id`. Un numéro réduit à l'indicatif
(`"+229"`) est ignoré. Réponse : l'objet client avec `id`, `createdAt`, `updatedAt`.

### 11.4 Facture

Création — `POST /api/factures` (client **ou** lignes obligatoires) :

```json
{
  "clientId": 15,
  "client": "Société Alpha",
  "dateIso": "2026-12-20",
  "dateEcheance": "2027-01-19",
  "devise": "XOF",
  "statut": "En attente",
  "description": "Prestation de décembre",
  "rabaisFcfa": "5000",
  "codePromo": "NOEL10",
  "entrepotId": 3,
  "lignes": [
    { "produitId": 8, "nom": "Licence logiciel", "quantite": "2", "prixUnitaire": "75000", "tva": "18" },
    { "nom": "Formation", "quantite": "1", "prixUnitaire": "100000", "tva": "18" }
  ],
  "paiement": {
    "conditionDelai": "30 jours",
    "modeNom": "Virement bancaire"
  }
}
```

- `tva` par défaut : `18` (%). Alias : `rows` pour `lignes`, `prix` pour `prixUnitaire`,
  `taxe` pour `tva`, `rabais` pour `rabaisFcfa`.
- Le **numéro** est attribué automatiquement à l'émission (statut ≠ `Brouillon`), sauf si
  `facture` est fourni (doit être libre, sinon `409`).
- Totaux calculés par le serveur : `montantHt`, `montantTva`, `rabaisMontant`, `montantTtc`.
- Sans `dateEcheance`, elle est déduite de `paiement.conditionDelai`.
- Les factures émises sont synchronisées vers Quitus si l'entreprise a l'offre Quitus.

Champs calculés dans les réponses : `solde`, `soldeAffiche`, `totalEncaisse`, `totalAvoir`,
`montantDu`, `enRetard`, `joursRetard`, `statut` (recalculé selon les paiements et avoirs).

Encaissement — `POST /api/factures/:id/encaissements` :

```json
{ "montant": "100000", "reference": "VIR-2026-1220-001", "mode": "Virement", "provider": "banque" }
```

Règles : facture émise et non annulée, `reference` ≥ 4 caractères et unique, montant > 0 et
≤ solde. Réponse `201` : `{ facture, encaissement }`.

### 11.5 Produit

```json
{
  "name": "Licence logiciel",
  "sku": "LIC-001",
  "category": "Logiciels",
  "stock": 120,
  "price": "75000",
  "status": "Actif",
  "description": "Licence annuelle",
  "image": "data:image/png;base64,iVBORw0..."
}
```

`name` obligatoire, `stock` entier ≥ 0, `status` ∈ `Actif` / `Inactif`.

### 11.6 Congé (validation RH)

```http
PATCH /api/rh/conges/42/statut
{ "statut": "Validé", "commentaireRh": "Bon repos", "deduireCongeAnnuel": false }
```

### 11.7 Demande d'inscription publique

```http
POST /api/public/applications
{
  "source": "registration",
  "companyName": "Mon Entreprise SARL",
  "companyType": "standalone",
  "country": "SN",
  "city": "Dakar",
  "address": "Plateau",
  "companyPhone": "+221 33 000 00 00",
  "website": "https://mon-entreprise.sn",
  "employeeCount": "11-50",
  "taxId": "0012345 2G3",
  "requestedModules": ["rh", "factures"],
  "contactName": "Awa Diallo",
  "contactRole": "Gérante",
  "contactEmail": "awa@mon-entreprise.sn",
  "contactPhone": "+221 77 000 00 00",
  "message": "Nous souhaitons démarrer en janvier."
}
```

Réponses : `201` enregistrée, `400` champs invalides, `409` demande déjà en cours pour cet e-mail,
`409` `EMAIL_ALREADY_REGISTERED` si un compte GIE actif existe déjà avec cet e-mail,
`429` au-delà de 10 envois / heure / IP. `source: "demo"` pour une demande de démonstration.

---

## 12. Intégrations serveur à serveur

### 12.1 Webhook de paiement KPPAY

**Flux complet d'un paiement en ligne** :

1. L'entreprise crée une facture avec une configuration de paiement : la facture reçoit un
   **jeton de paiement** (`payToken`) et un `paiement.lienPaiement`.
2. Le client ouvre la page publique, qui appelle `GET /api/public/paiement/:token`.
3. `POST /api/public/paiement/:token/session` ouvre une session hébergée → redirection vers la
   passerelle.
4. La passerelle notifie GIE via le **webhook**.
5. Au retour, la page appelle `POST /api/public/paiement/:token/confirmer` avec `{ sessionId }`.

**Webhook** — `POST /api/public/paiement/webhook/kppay`

```http
POST /api/public/paiement/webhook/kppay
Content-Type: application/json
X-Kppay-Signature: 3f1c...e9   (HMAC-SHA256 hexadécimal du corps brut, clé = KPPAY_WEBHOOK_SECRET)

{ "session": "SESSION-ID-RENVOYÉ-À-L'OUVERTURE", "status": "paid", "amount": "175000", "currency": "XOF" }
```

- `status` succès : `success`, `succeeded`, `paid`, `completed`, `confirmed`.
- `status` échec : `failed`, `cancelled`, `canceled`, `error`, `expired`.
- Devise différente ou montant > solde → l'encaissement passe en `litige` (validation manuelle).
- **Idempotent** : un encaissement déjà `confirmé` renvoie `{ "statut": "confirmé" }`.
- `503` si `KPPAY_WEBHOOK_SECRET` n'est pas configuré ; `401` si la signature est invalide.

Calcul de la signature côté émetteur (Node.js) :

```js
import crypto from "node:crypto";
const body = JSON.stringify(payload);            // exactement les octets envoyés
const signature = crypto.createHmac("sha256", process.env.KPPAY_WEBHOOK_SECRET)
  .update(body).digest("hex");
```

Sans webhook, un paiement déclaré (`/confirmer` avec `{ reference }`) reste à valider par
l'entreprise via `POST /api/factures/:id/encaissements/:encId/valider`.

### 12.2 Pont Quitus

Authentification par en-tête **`X-Gie-Quitus-Ingest-Secret`** = `QUITUS_INGEST_SECRET`
(identique à `GIE_INGEST_SECRET` côté Quitus). `503` si le secret n'est pas configuré côté GIE,
`401` s'il ne correspond pas.

| Route | Rôle | Idempotence |
|---|---|---|
| `POST /api/internal/quitus/applications` | Crée une demande « En examen » (champs requis : `quitusSocieteId`, `companyName`, `contactEmail`, `contactName`). Avec `autoApprove: true`, crée directement la mère / filiale sous son parent. `422` `email_deja_utilise` si l'e-mail a déjà un compte GIE actif (ne pas relancer) | `201` créée, `200` déjà connue |
| `GET /api/internal/quitus/email-disponible?email=` | Vérifie qu'un e-mail n'est pas déjà lié à une autre entreprise GIE | Lecture |
| `POST /api/internal/quitus/companies/archive` | Société supprimée côté Quitus : retire l'offre Quitus aux entités liées et notifie | Oui |
| `POST /api/internal/quitus/companies/link` | Lie une entreprise GIE à une société Quitus (`409` si déjà liée ailleurs, sauf `remplacer: true`) | `deja_relie` |
| `POST /api/internal/quitus/companies/unlink` | Retire le lien | Oui |

Dans l'autre sens, GIE lit Quitus avec un compte technique (`QUITUS_API_URL`, `QUITUS_EMAIL`,
`QUITUS_PASSWORD`) : ces identifiants ne quittent jamais le serveur.

Après confirmation d'un nouveau login administrateur, GIE appelle aussi
`POST {QUITUS_API}/api/plateforme/internal/gie/administrateurs/email`
(voir [`QUITUS_CHANGEMENT_EMAIL_ADMIN.md`](./QUITUS_CHANGEMENT_EMAIL_ADMIN.md)).
L'e-mail de contact de la fiche entreprise n'emprunte pas ce flux.

---

## 13. Guide d'intégration pas à pas

### 13.1 Choisir le mode d'intégration

| Besoin | Mode recommandé |
|---|---|
| ERP, middleware, synchronisation nocturne, BI | **Serveur à serveur en Bearer** avec un compte de service |
| Application web tierce (navigateur) | Backend intermédiaire (BFF) en Bearer, ou cookie + CORS si même site |
| Application mobile | Bearer (stocker le jeton dans le trousseau sécurisé du téléphone) |
| Site vitrine (inscription, tarifs) | Routes `/api/public/*` sans authentification |
| Passerelle de paiement | Webhook signé (§12.1) |
| Quitus | Routes `/api/internal/quitus/*` (§12.2) |

### 13.2 Créer un compte de service

1. Connecté en `company_admin`, créez un **rôle d'entreprise** dédié
   (`POST /api/settings/roles`) avec uniquement les modules nécessaires
   (ex. `factures: write`, `crm: read`) — principe du moindre privilège.
2. Créez un gestionnaire (`POST /api/settings/users`) avec une adresse dédiée
   (ex. `integration-erp@mon-entreprise.com`) et ce rôle.
3. Connectez-vous une fois avec le mot de passe temporaire et changez-le
   (`POST /api/auth/change-password`), sinon toutes les routes renvoient
   `PASSWORD_CHANGE_REQUIRED`.
4. Stockez l'e-mail et le mot de passe dans un coffre-fort de secrets (pas dans le code).

> Pour une intégration multi-filiales, utilisez un compte admin du siège et l'en-tête
> `X-Company-Id` (§6).

### 13.3 Cycle de vie du jeton

```
┌──────────────┐   POST /auth/login   ┌──────────────┐
│ Intégration  │ ───────────────────▶ │   API GIE    │
│              │ ◀─ Set-Cookie: gie_session=<JWT>    │
│              │                      │              │
│  Bearer JWT  │ ───── GET/POST ────▶ │              │
│              │ ◀──── 200 / 201 ──── │              │
│              │                      │              │
│   401 reçu   │ ── reconnexion (1 fois) puis rejoue │
└──────────────┘                      └──────────────┘
```

- Connectez-vous **une fois**, réutilisez le jeton pendant sa validité (8 h par défaut).
- Sur `401`, reconnectez-vous **une seule fois** puis rejouez la requête ; en cas de nouvel
  échec, alertez (compte désactivé, mot de passe changé…).
- Ne vous reconnectez pas en boucle : 3 échecs en 15 min bloquent le couple IP + e-mail.

### 13.4 Bonnes pratiques

- **Vérifiez le profil** (`GET /api/auth/me`) au démarrage : `modules`, `companyPermissions`,
  `withQuitus` indiquent ce que le compte peut réellement faire.
- **Idempotence** : l'API n'accepte pas de clé d'idempotence. Avant de recréer une ressource après
  un timeout, recherchez-la (ex. référence d'encaissement unique, numéro de facture). Les
  références d'encaissement en double sont refusées par le serveur, ce qui protège les paiements.
- **Imports en masse** : préférez `POST /api/clients/batch` et `POST /api/produits/batch`.
- **Synchronisation incrémentale** : sans pagination ni filtre `updatedAt` côté serveur,
  comparez `updatedAt` côté client après un `GET` de liste.
- **Messagerie projets** : utilisez `?after=<dernierId>` pour ne récupérer que les nouveaux
  messages.
- **Fichiers** : encodez en data URL base64 ; prévoyez +33 % de taille ; 40 Mo max par requête.
- **Journalisation** : conservez l'`errorId` des erreurs `5xx` pour le support.
- **Maintenance** : sur `503 MAINTENANCE`, réessayez plus tard avec un délai croissant.
- **Fuseau / formats** : envoyez des dates ISO `AAAA-MM-JJ` et des montants sans séparateur de
  milliers.

---

## 14. Exemples de clients

### 14.1 cURL

```bash
API=https://api.exemple.com/api

# 1. Connexion : on récupère le JWT depuis le cookie gie_session
TOKEN=$(curl -s -D - -o /dev/null -X POST "$API/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"email":"integration-erp@mon-entreprise.com","password":"'"$GIE_PASSWORD"'"}' \
  | grep -i '^set-cookie: gie_session=' | sed -E 's/.*gie_session=([^;]+).*/\1/')

# 2. Lecture
curl -s "$API/clients" -H "Authorization: Bearer $TOKEN"

# 3. Création d'une facture
curl -s -X POST "$API/factures" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"client":"Société Alpha","devise":"XOF","lignes":[{"nom":"Formation","quantite":"1","prixUnitaire":"100000","tva":"18"}]}'

# 4. Ciblage d'une filiale (compte admin du siège)
curl -s "$API/rh/employes" -H "Authorization: Bearer $TOKEN" -H "X-Company-Id: 27"
```

### 14.2 Node.js (18+, `fetch` natif)

```js
// gieClient.js
export class GieClient {
  constructor({ baseUrl, email, password, companyId = null }) {
    this.baseUrl = baseUrl.replace(/\/$/, "");
    this.email = email;
    this.password = password;
    this.companyId = companyId;
    this.token = null;
  }

  async login() {
    const res = await fetch(`${this.baseUrl}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: this.email, password: this.password }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new GieError(res.status, body);

    // Hors production le jeton est dans le corps ; en production, seulement dans le cookie.
    const cookie = (res.headers.getSetCookie?.() || [res.headers.get("set-cookie") || ""])
      .find((c) => c.startsWith("gie_session="));
    this.token = body.token || cookie?.split(";")[0].slice("gie_session=".length);
    if (!this.token) throw new Error("Jeton de session introuvable dans la réponse");
    return body.user;
  }

  async request(method, path, { body, query, retry = true } = {}) {
    if (!this.token) await this.login();
    const url = new URL(`${this.baseUrl}${path}`);
    Object.entries(query || {}).forEach(([k, v]) => v != null && url.searchParams.set(k, v));

    const headers = { Authorization: `Bearer ${this.token}` };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (this.companyId) headers["X-Company-Id"] = String(this.companyId);

    const res = await fetch(url, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });

    if (res.status === 401 && retry) {
      this.token = null;
      return this.request(method, path, { body, query, retry: false });
    }
    const data = await res.json().catch(() => null);
    if (!res.ok) throw new GieError(res.status, data);
    return data;
  }

  get(path, query) { return this.request("GET", path, { query }); }
  post(path, body) { return this.request("POST", path, { body }); }
  patch(path, body) { return this.request("PATCH", path, { body }); }
  put(path, body) { return this.request("PUT", path, { body }); }
  delete(path) { return this.request("DELETE", path); }
}

export class GieError extends Error {
  constructor(status, body) {
    super(body?.message || `Erreur HTTP ${status}`);
    this.status = status;
    this.code = body?.code || null;
    this.errorId = body?.errorId || null;
  }
}
```

Utilisation :

```js
import { GieClient } from "./gieClient.js";

const gie = new GieClient({
  baseUrl: process.env.GIE_API_URL,          // https://api.exemple.com/api
  email: process.env.GIE_EMAIL,
  password: process.env.GIE_PASSWORD,
});

const clients = await gie.get("/clients");
const facture = await gie.post("/factures", {
  clientId: clients[0].id,
  client: clients[0].nom,
  devise: "XOF",
  lignes: [{ nom: "Abonnement", quantite: "1", prixUnitaire: "50000", tva: "18" }],
});
await gie.post(`/factures/${facture.id}/encaissements`, {
  montant: String(facture.montantTtc),
  reference: "VIR-ERP-000123",
  mode: "Virement",
});
```

### 14.3 Python (`requests`)

```python
import os
import requests


class GieClient:
    def __init__(self, base_url, email, password, company_id=None):
        self.base_url = base_url.rstrip("/")
        self.email = email
        self.password = password
        self.company_id = company_id
        self.session = requests.Session()
        self.token = None

    def login(self):
        r = self.session.post(
            f"{self.base_url}/auth/login",
            json={"email": self.email, "password": self.password},
            timeout=30,
        )
        r.raise_for_status()
        body = r.json()
        # Hors production : body["token"] ; en production : valeur du cookie gie_session
        self.token = body.get("token") or r.cookies.get("gie_session")
        if not self.token:
            raise RuntimeError("Jeton de session introuvable")
        return body["user"]

    def request(self, method, path, json=None, params=None, retry=True):
        if not self.token:
            self.login()
        headers = {"Authorization": f"Bearer {self.token}"}
        if self.company_id:
            headers["X-Company-Id"] = str(self.company_id)
        r = requests.request(
            method, f"{self.base_url}{path}",
            headers=headers, json=json, params=params, timeout=60,
        )
        if r.status_code == 401 and retry:
            self.token = None
            return self.request(method, path, json, params, retry=False)
        if not r.ok:
            data = r.json() if r.content else {}
            raise RuntimeError(f"{r.status_code} {data.get('code') or ''} {data.get('message')} {data.get('errorId') or ''}")
        return r.json() if r.content else None


gie = GieClient(os.environ["GIE_API_URL"], os.environ["GIE_EMAIL"], os.environ["GIE_PASSWORD"])
for employe in gie.request("GET", "/rh/employes"):
    print(employe["matricule"], employe["fullName"], employe["statut"])
```

### 14.4 Navigateur (application web sur le même site que l'API)

```js
const API = "https://api.exemple.com/api";

async function gie(path, { method = "GET", body } = {}) {
  const res = await fetch(`${API}${path}`, {
    method,
    credentials: "include",                       // envoie le cookie gie_session
    headers: {
      "X-Requested-With": "XMLHttpRequest",       // obligatoire pour POST/PUT/PATCH/DELETE (CSRF)
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => null);
  if (res.status === 401) window.location.assign("/login");
  if (res.status === 403 && data?.code === "PASSWORD_CHANGE_REQUIRED") {
    window.location.assign("/changer-mot-de-passe");
  }
  if (!res.ok) throw Object.assign(new Error(data?.message), { status: res.status, ...data });
  return data;
}

await gie("/auth/login", { method: "POST", body: { email, password } });
const { user } = await gie("/auth/me");
```

Prérequis : l'origine de l'application doit figurer dans `CORS_ORIGIN`.

### 14.5 Générer un SDK depuis OpenAPI

```bash
curl -o gie-openapi.json http://localhost:3002/api/openapi.json
npx @openapitools/openapi-generator-cli generate -i gie-openapi.json -g typescript-fetch -o ./sdk-gie
```

> Le SDK généré ne couvrira que les 164 opérations annotées ; complétez avec le client générique
> ci-dessus pour les autres routes du §10.

---

## 15. Limites actuelles et recommandations

| Limite | Conséquence pour l'intégrateur | Évolution suggérée |
|---|---|---|
| Pas de clé d'API, authentification par compte utilisateur | Créer un compte de service et gérer la reconnexion | Jetons d'API longue durée révocables, par entreprise |
| JWT absent du corps en production | Lire le cookie `gie_session` de la réponse de login | Endpoint dédié aux clients machine |
| Pas de pagination ni de filtre `updatedAt` | Listes complètes à chaque appel | `?page`, `?limit`, `?updatedSince` |
| Pas de webhooks sortants (hors notifications internes) | Interroger périodiquement (polling) | Webhooks d'événements (facture payée, congé validé…) |
| Pas de clé d'idempotence | Vérifier l'existence avant de rejouer une création | En-tête `Idempotency-Key` |
| Spécification OpenAPI partielle (164 / ~280 opérations) | S'appuyer sur ce document pour le reste | Compléter les annotations `@openapi` |
| Fichiers en base64 dans le JSON | +33 % de volume, limite 40 Mo | Upload `multipart` ou URL pré-signées |
| Pas de versionnement d'URL (`/api/v1`) | Suivre les évolutions du backend | Introduire `/api/v1` avant ouverture à des tiers |

---

## 16. Annexes

### 16.1 Variables d'environnement utiles à l'intégration

| Variable | Rôle | Défaut |
|---|---|---|
| `PORT` | Port d'écoute | `3002` |
| `NODE_ENV` | `production` active les garde-fous | — |
| `JWT_SECRET` | Clé de signature (≥ 32 caractères en production) | — |
| `JWT_EXPIRES_IN` | Durée de session (`8h`, `30m`, `7d`) | `8h` |
| `CORS_ORIGIN` | Origines navigateur autorisées (virgules) | `http://localhost:5173,http://127.0.0.1:5173` |
| `APP_PUBLIC_URL` | URL du frontend (liens dans les e-mails) | `http://localhost:5173` |
| `COOKIE_SECURE` / `COOKIE_SAMESITE` / `COOKIE_DOMAIN` | Paramètres du cookie de session | `true` en prod / `lax` / hôte de l'API |
| `AUTH_TOKEN_IN_BODY` | Renvoie le JWT dans le JSON de login (ignoré en production) | `true` hors prod |
| `ENABLE_API_DOCS` | Swagger, `openapi.json`, matrice | `true` hors prod |
| `LOGIN_RATE_LIMIT_MAX` / `API_RATE_LIMIT_MAX` | Limites de débit | `3` / `2000` |
| `DATABASE_URL` / `DATABASE_PATH` | PostgreSQL / SQLite | SQLite `./data/gie.sqlite` |
| `KPPAY_WEBHOOK_SECRET` | Secret HMAC du webhook de paiement | vide = webhook fermé |
| `QUITUS_INGEST_SECRET` | Secret du pont Quitus → GIE | vide = ingest fermé |
| `QUITUS_API_URL`, `QUITUS_EMAIL`, `QUITUS_PASSWORD` | Compte technique GIE → Quitus | — |
| `EXCHANGE_RATES_URL`, `EXCHANGE_RATES_TTL_MINUTES` | Source et cache des taux de change | `open.er-api.com`, 60 min |
| `MAIL_PROVIDER`, `RESEND_API_KEY`, `MAIL_FROM`, `SMTP_*` | Envoi d'e-mails (invitations, liens de paiement, relances) | — |

### 16.2 Démarrage local pour tester une intégration

```bash
cd gie_api
npm install
cp .env.example .env          # renseigner SEED_SUPER_ADMIN_PASSWORD
npm run demo:reset            # base de démonstration
npm run dev                   # http://localhost:3002 — Swagger sur /api/docs
```

Comptes de démonstration (après seed — la connexion se fait **par e-mail**) :

| Rôle | E-mail | Mot de passe |
|---|---|---|
| Admin entreprise | `admin@gie-platform.com` | `admin123` |
| Employé (Jeanne Dubois) | `jeanne@gmail.com` | `employe123` |
| Super-admin | `admin.gie@k-polygone.fr` | valeur de `SEED_SUPER_ADMIN_PASSWORD` |

### 16.3 Checklist avant mise en production d'une intégration

- [ ] Compte de service dédié, rôle d'entreprise au moindre privilège, mot de passe changé et stocké dans un coffre-fort.
- [ ] Appels en HTTPS uniquement ; jeton jamais journalisé.
- [ ] Gestion du `401` (une reconnexion), du `403 PASSWORD_CHANGE_REQUIRED`, du `429` (attente) et du `503 MAINTENANCE`.
- [ ] Origine ajoutée à `CORS_ORIGIN` si appel depuis un navigateur.
- [ ] `X-Company-Id` positionné pour les opérations sur une filiale.
- [ ] `KPPAY_WEBHOOK_SECRET` / `QUITUS_INGEST_SECRET` générés (`openssl rand -hex 32`) et partagés par un canal sûr.
- [ ] Tests de bout en bout sur un environnement de démonstration (`npm run demo:reset`) avant la production.
- [ ] Journalisation de l'`errorId` des réponses `5xx`.
