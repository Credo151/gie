# Contrat frontend ↔ API

Ce document résume comment le frontend `gie_platform` dialogue avec le backend `gie_api`.
La **référence complète** des endpoints (≈ 280 opérations), des payloads et des règles d'accès est
dans [`gie_api/docs/API_INTEGRATION.md`](../../../gie_api/docs/API_INTEGRATION.md).
Documentation interactive : `http://localhost:3002/api/docs` (hors production).

## Configuration

`gie_platform/.env` :

```env
VITE_USE_MOCK_JSON=false
VITE_API_BASE_URL=http://localhost:3002/api
```

Le port `3002` est celui de l'API par défaut. Quand front et API sont servis sur le même domaine
(Docker, Vercel), utilisez `VITE_API_BASE_URL=/api`.

## Session

1. `POST /auth/login` avec `{ "email": "...", "password": "..." }` (le champ `username` est
   accepté comme alias mais doit contenir une adresse e-mail).
2. L'API pose le cookie **HttpOnly** `gie_session` (`Path=/api`) et renvoie `{ user }`.
   Le jeton n'est jamais lu ni stocké par le JavaScript ; seul `user` est conservé en
   `localStorage` pour l'affichage.
3. Au chargement de l'application, `GET /auth/me` reconstruit la session.
4. `POST /auth/logout` supprime le cookie.

`src/services/apiClient.js` ajoute à **toutes** les requêtes vers `VITE_API_BASE_URL` :

- `credentials: "include"` (envoi du cookie) ;
- `X-Requested-With: XMLHttpRequest` (protection anti-CSRF exigée par l'API sur les écritures).

Il réagit aussi aux réponses :

| Réponse | Comportement |
|---|---|
| `401` (hors `/auth/login`, `/auth/me`, `/auth/logout`…) | Retour à la page de connexion |
| `403` + `code: "PASSWORD_CHANGE_REQUIRED"` | Redirection vers `/changer-mot-de-passe` |

## Objet `user`

```json
{
  "id": "12",
  "username": "admin",
  "email": "admin@gie-platform.com",
  "role": "company_admin",
  "fullName": "Administrateur",
  "status": "active",
  "mustChangePassword": false,
  "companyId": 1,
  "companyType": "standalone",
  "companyName": "Entreprise démo",
  "parentId": null,
  "modules": ["rh", "crm", "factures", "produits", "projets", "statistiques", "administrations"],
  "hasGroupView": false,
  "withQuitus": false,
  "quitusSocieteId": null
}
```

Selon le rôle s'ajoutent `employeeId` (employé), `permissions` (staff GIE),
`companyRole` / `companyPermissions` / `companyActions` (gestionnaire `company_user`) et
`impersonation` (consultation « connecté en tant que », lecture seule).

Rôles : `super_admin`, `gie_finance`, `gie_support`, `gie_ops`, `company_admin` (alias `admin`),
`rh_manager`, `company_user`, `employee`.

## Contexte filiale

Un admin de siège ou d'entreprise mère agit sur une filiale avec l'en-tête `X-Company-Id`
(ou `?companyId=`), géré par `src/services/subsidiaryContext.js`. Une entité hors du périmètre
répond **403** : il n'y a jamais de repli silencieux vers le siège.

## Services frontend → préfixes API

| Service (`src/services/`) | Préfixe API |
|---|---|
| `authService` | `/auth/*` |
| `adminPlatformService`, `companiesService`, `applicationsService`, `moduleRequestsService`, `pricingPlansService`, `tvaControlService` | `/admin/*`, `/public/applications`, `/public/pricing-plans` |
| `employesService`, `departementsService`, `congesService`, `leaveTypesService`, `paieService`, `presencesService`, `evaluationsService`, `recrutementService`, `documentsRhService` | `/rh/*`, `/settings/entreprise/types-conges` (et `/employee/*` pour les vues employé) |
| `impotsService` | `/impots/*` |
| `groupService`, `subsidiaryContext` | `/group/*` |
| `clientService`, `crmClientGroupsService`, `supportTicketsService` | `/clients`, `/client-groups`, `/support-tickets`, `/entrepots` |
| `factureService`, `nouvelleFactureService`, `noteCreditService`, `abonnementService`, `codePromoService`, `exchangeRateService` | `/factures/*`, `/public/paiement/*`, `/exchange-rates` |
| `produitsService` | `/produits/*` |
| `projetService`, `projectMessagesService` | `/projects/*` |
| `contratsService`, `agendaService` | `/contrats`, `/agenda` |
| `quitusService`, `quitusLinkService` | `/quitus/*`, `/settings/entreprise/quitus` |
| `entrepriseService`, `fiscalConfigService`, `paiementConfigService`, `companyTeamService` | `/settings/*`, `/employee/entreprise` |
| `kppayService` | `/paiement/kppay`, `/admin/platform/kppay` |
| `dashboardService` | `/dashboard/resume` |
| `employeePortalService` | `/employee/*`, `/notifications` |
| `formationsService` | Aucun endpoint (module à venir) |

## Erreurs

Toutes les erreurs ont la forme `{ "message": "...", "code": "..." }` (le `code` est optionnel).
Statuts usuels : `400` validation, `401` session absente ou expirée, `403` droits / module inactif /
CSRF, `404` introuvable, `409` conflit métier, `413` fichier trop lourd, `429` trop de requêtes,
`503` maintenance (`code: "MAINTENANCE"`). En production, les erreurs `5xx` renvoient un message
générique et un `errorId` à communiquer au support.

## Mode sans API

Avec `VITE_USE_MOCK_JSON=true`, les services lisent `public/data/*.json` et simulent les comptes
de démonstration dans `authService` : voir [`DATA_SOURCES.md`](./DATA_SOURCES.md).
