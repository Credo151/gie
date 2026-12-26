# Intégration GIE ↔ Quitus — création automatique des mères et filiales

> Document à destination de l'équipe Quitus.
> Objet : ce que Quitus doit paramétrer et implémenter pour que les **entreprises mères** et **filiales**
> créées dans GIE par un siège déjà validé obtiennent automatiquement leur société Quitus, et soient reliées à GIE ;
> et pour que les **suppressions** restent propres à chaque plateforme, avec notification de l'autre (section 6).
> Le sens inverse (mère / filiale créée dans Quitus puis dans GIE) est décrit en section 7, et la
> vérification croisée des e-mails administrateurs en section 8.
> La **correction ultérieure** du login administrateur (GIE prévient Quitus, qui renvoie les accès)
> est décrite dans [`QUITUS_CHANGEMENT_EMAIL_ADMIN.md`](./QUITUS_CHANGEMENT_EMAIL_ADMIN.md).
> Référence complète de l'API GIE : [`API_INTEGRATION.md`](./API_INTEGRATION.md).

---

## 1. Contexte

Hiérarchie GIE (`company_type`) :

| Type GIE     | Rôle                                                        | Parent         |
| ------------ | ----------------------------------------------------------- | -------------- |
| `holding`    | Siège du groupe                                             | —              |
| `mother`     | Entreprise mère (ex. une zone / un pays)                    | siège          |
| `subsidiary` | Filiale                                                     | mère **ou** siège directement |

**Flux existant (inchangé)** : un siège demande « GIE + Quitus » → le super-admin GIE valide → GIE envoie
`POST /api/plateforme/internal/gie/demandes` → Quitus place la demande dans sa file d'inscriptions →
validation manuelle Quitus → Quitus crée la société puis appelle `POST /api/internal/quitus/companies/link` sur GIE.
La même demande (même endpoint, même corps, sans `autoApprove`) part aussi quand le super-admin GIE crée
directement un siège ou une entreprise autonome avec l'offre « GIE + Quitus », active cette offre sur une
entreprise existante, ou clique sur « Renvoyer la demande à Quitus » dans sa fiche. Un renvoi garde le même
`gieCompanyId` : Quitus doit répondre `deja_connue` sans créer de doublon.

**Nouveau flux** : quand ce siège (déjà validé par Quitus) crée une mère ou une filiale avec l'offre Quitus,
GIE envoie automatiquement une demande sur **le même endpoint**, marquée `autoApprove: true` et accompagnée
de l'identifiant Quitus de l'entité parente. Quitus doit **créer la société sans validation manuelle**,
la rattacher au groupe Quitus du parent, puis rappeler GIE pour faire le lien.

---

## 2. Configuration partagée (à vérifier des deux côtés)

| Paramètre                  | Côté GIE (`gie_api/.env`)       | Côté Quitus                                      |
| -------------------------- | ------------------------------- | ------------------------------------------------ |
| URL de l'API Quitus        | `QUITUS_API_URL`                | —                                                |
| URL de l'API GIE           | —                               | URL de base GIE (ex. `https://api.gie.xxx/api`)  |
| Secret partagé             | `QUITUS_INGEST_SECRET`          | **même valeur**, dans les deux sens              |
| Compte technique (lecture) | `QUITUS_EMAIL` / `QUITUS_PASSWORD` | compte de service actif                       |

- Header d'authentification, dans les **deux sens** : `X-Gie-Quitus-Ingest-Secret: <secret>`.
- Le secret ne doit jamais transiter en query string ni apparaître dans les logs.
- Si GIE n'a pas de secret configuré, ses endpoints internes répondent `503` ; un secret faux répond `401`.

---

## 3. GIE → Quitus : demande de création de société

`POST {QUITUS_API_URL}/api/plateforme/internal/gie/demandes`

### 3.1 Corps envoyé

Champs **déjà envoyés** pour un siège (inchangés) :

| Champ           | Type     | Description                                            |
| --------------- | -------- | ------------------------------------------------------ |
| `gieCompanyId`  | string   | Identifiant GIE de l'entité — **clé d'idempotence**    |
| `companyName`   | string   | Raison sociale                                         |
| `companyType`   | string   | `holding` \| `mother` \| `subsidiary` \| `standalone`  |
| `country`       | string   | Pays (libellé ou code ISO2, ex. « Bénin » / `BJ`)      |
| `city`          | string   | Ville (peut être vide)                                 |
| `companyPhone`  | string   | Format `+` puis 8 à 15 chiffres, ou vide               |
| `contactPhone`  | string   | Idem                                                   |
| `taxId`         | string   | NIF / IFU (peut être vide)                             |
| `contactName`   | string   | Nom de l'administrateur de l'entité                    |
| `contactEmail`  | string   | E-mail de connexion de l'administrateur (minuscules)   |
| `gieModules`    | string[] | Modules GIE actifs (ex. `["rh","finance","stock"]`)    |

**Nouveaux champs** (présents uniquement pour `mother` et `subsidiary`) :

| Champ                    | Type    | Description                                                                  |
| ------------------------ | ------- | ---------------------------------------------------------------------------- |
| `parentGieCompanyId`     | string  | Identifiant GIE du parent direct (siège ou mère)                             |
| `parentQuitusSocieteId`  | string  | **Société Quitus du parent direct** (toujours renseigné : GIE n'envoie rien tant que le parent n'est pas relié) |
| `groupeGieCompanyId`     | string  | Identifiant GIE du siège du groupe                                           |
| `groupeQuitusSocieteId`  | string  | Société Quitus du siège (vide si le siège n'est pas relié — cas rare)        |
| `autoApprove`            | boolean | Toujours `true` : la demande ne doit **pas** passer par la file manuelle     |

Exemple :

```json
{
  "gieCompanyId": "33",
  "companyName": "K-Polygone Bénin",
  "companyType": "subsidiary",
  "country": "Bénin",
  "city": "Cotonou",
  "companyPhone": "+2290166658681",
  "contactPhone": "+2290166658681",
  "taxId": "3202412345678",
  "contactName": "Awa Dossou",
  "contactEmail": "admin@kpolygone.bj",
  "gieModules": ["rh", "finance"],
  "parentGieCompanyId": "16",
  "parentQuitusSocieteId": "soc_8f2a…",
  "groupeGieCompanyId": "2",
  "groupeQuitusSocieteId": "soc_12bc…",
  "autoApprove": true
}
```

### 3.2 Traitement attendu côté Quitus

1. **Vérifier l'autorisation** : `parentQuitusSocieteId` doit exister, être actif, et être lié au
   `parentGieCompanyId` (lien créé lors d'un précédent `companies/link`). Sinon → `422`.
2. **Si `autoApprove === true`** et parent valide : créer immédiatement la société, **sans** la placer
   dans la file d'inscriptions manuelle.
   - Rattacher la nouvelle société au même groupe Quitus que `parentQuitusSocieteId`
     (hiérarchie mère / filiale côté Quitus si elle existe).
   - Hériter du plan / abonnement Quitus du groupe (le siège a déjà souscrit).
   - Créer le compte utilisateur administrateur avec `contactEmail` / `contactName`
     et lui envoyer l'invitation habituelle de Quitus.
3. **Appeler GIE** pour relier la société (section 4), puis répondre à GIE.
4. Si `autoApprove` est absent ou faux : comportement actuel (file manuelle).

### 3.3 Réponses attendues

| Statut | Corps                                                     | Quand                                                   | Comportement GIE                 |
| ------ | --------------------------------------------------------- | ------------------------------------------------------- | -------------------------------- |
| `201`  | `{ "etat": "creee", "demandeId": "…", "quitusSocieteId": "…" }` | Société créée                                           | OK                               |
| `200`  | `{ "etat": "deja_connue", "demandeId": "…", "quitusSocieteId": "…" }` | `gieCompanyId` déjà traité (**idempotence obligatoire**) | OK                               |
| `409`  | `{ "message": "…" }`                                      | Conflit temporaire (ex. parent en cours de création)    | **Rejoué** (file GIE, toutes les 5 min) |
| `503`  | `{ "message": "…" }`                                      | Indisponibilité                                         | **Rejoué**                       |
| `401`  | `{ "message": "…" }`                                      | Secret invalide                                         | Abandon, erreur affichée         |
| `422`  | `{ "message": "…", "detail": … }`                         | Données invalides / parent inconnu ou non lié           | Abandon, erreur affichée         |

> Important : GIE rejoue les `409` et `503` avec **exactement le même corps**. Le traitement doit donc
> être idempotent sur `gieCompanyId` : un renvoi ne doit jamais créer de doublon de société.

---

## 4. Quitus → GIE : lien société (callback)

Dès que la société est créée, Quitus appelle :

`POST {GIE_API_URL}/internal/quitus/companies/link`
Header : `X-Gie-Quitus-Ingest-Secret: <secret>`

```json
{
  "gieCompanyId": 33,
  "quitusSocieteId": "soc_9d41…",
  "companyName": "K-Polygone Bénin",
  "countryCode": "BJ",
  "remplacer": false
}
```

| Statut | Corps                                    | Signification                                             |
| ------ | ---------------------------------------- | --------------------------------------------------------- |
| `201`  | `{ "etat": "relie", "gieCompanyId": 33 }` | Lien créé                                                 |
| `200`  | `{ "etat": "deja_relie", … }`            | Même lien déjà en place (idempotent)                      |
| `409`  | `{ "message": "…" }`                     | Entité GIE déjà reliée à une **autre** société Quitus — renvoyer avec `remplacer: true` uniquement si correction volontaire |
| `400`  | `{ "message": "…" }`                     | `gieCompanyId` ou `quitusSocieteId` manquant              |
| `401` / `503` | `{ "message": "…" }`              | Secret invalide / non configuré côté GIE                  |

À la réception du lien, GIE :
- enregistre `quitusSocieteId` sur l'entité et synchronise les modules ;
- **si l'entité est un siège ou une mère**, envoie automatiquement les demandes (section 3) de ses
  enfants en attente. Une filiale dont la mère n'était pas encore reliée part donc dès la liaison de la mère.

Si l'appel échoue (GIE indisponible), Quitus doit **réessayer** (backoff conseillé : 1 min, 5 min, 15 min, 1 h, puis toutes les heures pendant 24 h).

---

## 5. Ordre et cas particuliers

- **Ordre** : GIE n'envoie jamais une filiale avant que son parent ait un `quitusSocieteId`.
  Lors d'un rattrapage, les mères partent avant les filiales.
- **Filiale rattachée directement au siège** : `parentGieCompanyId` = `groupeGieCompanyId`
  et `parentQuitusSocieteId` = `groupeQuitusSocieteId`.
- **Rattrapage** : les entités créées avant cette évolution sont envoyées quand le siège clique
  « Synchroniser les filiales » dans GIE, ou via le bouton « Relancer la demande Quitus » de leur fiche.
  Les mêmes règles d'idempotence s'appliquent.
- **Suppressions** : voir section 6 (le comportement de `POST /internal/quitus/companies/archive` change).
  `POST /internal/quitus/companies/unlink` est inchangé.
- **Factures / tiers** : une fois reliée, la filiale utilise sa propre `quitusSocieteId` pour
  `/api/comptabilite/internal/gie/tiers` et les factures. Rien à changer de ce côté.
- **Société supprimée puis réactivée** : si le siège GIE réactive Quitus sur une entité dont la société
  avait été supprimée dans Quitus, GIE renvoie une demande (section 3) avec le même `gieCompanyId`.
  Quitus doit alors **créer une nouvelle société** (l'ancienne étant supprimée) et non répondre `deja_connue`
  avec l'identifiant supprimé.

---

## 6. Suppressions et notifications (nouveau — changement de contrat)

### 6.1 Règles

| Règle | Détail |
| ----- | ------ |
| Chaque côté ne supprime que chez lui | Une suppression dans GIE **ne supprime rien** dans Quitus, et inversement. |
| Cascade mère → filiales | Supprimer une mère supprime ses filiales, **de chaque côté** (GIE le fait chez lui ; Quitus doit le faire chez lui). |
| Notification de l'autre côté | Chaque suppression est notifiée à l'autre plateforme, qui l'affiche à ses administrateurs. |
| Finance conditionnée par Quitus | Quand Quitus supprime la société d'une entité, GIE garde l'entité active mais lui retire l'offre Quitus et le module **Finances**. |

### 6.2 GIE → Quitus : notification d'une suppression dans GIE (nouveau point d'entrée à créer)

`POST {QUITUS_API_URL}/api/plateforme/internal/gie/notifications`
Header : `X-Gie-Quitus-Ingest-Secret: <secret>`

Envoyé quand une entité GIE est supprimée **et** qu'elle (ou une de ses entités rattachées) est reliée à Quitus.
Une seule notification par suppression, avec la cascade :

```json
{
  "notificationId": "entite_supprimee_gie:16",
  "evenement": "entite_supprimee_gie",
  "gieCompanyId": "16",
  "quitusSocieteId": "soc_MERE",
  "companyName": "KP PAY SAS",
  "companyType": "mother",
  "parentGieCompanyId": "2",
  "supprimeeLe": "2026-12-24T14:40:00.000Z",
  "cascade": [
    { "gieCompanyId": "17", "quitusSocieteId": "soc_TOGO", "companyName": "KP PAY TOGO", "companyType": "subsidiary" }
  ]
}
```

| Champ | Description |
| ----- | ----------- |
| `notificationId` | Clé d'idempotence : GIE peut renvoyer la même notification (file d'attente). |
| `evenement` | `entite_supprimee_gie` (d'autres événements pourront s'ajouter ; ignorer ceux qui sont inconnus avec `200`). |
| `quitusSocieteId` | Société Quitus de l'entité supprimée, ou `null` si elle n'était pas reliée. |
| `cascade` | Entités rattachées supprimées en même temps **et reliées** à Quitus (vide sinon). |

Traitement attendu côté Quitus :

1. **Ne rien supprimer** ni désactiver automatiquement.
2. Afficher une notification aux administrateurs Quitus de la société concernée (et du groupe),
   par ex. « L'entité GIE KP PAY SAS a été supprimée dans GIE, ainsi que 1 filiale reliée ».
3. Optionnel : marquer le lien GIE de ces sociétés comme « entité GIE supprimée » (plus d'envoi attendu de GIE).

Réponses attendues :

| Statut | Quand | Comportement GIE |
| ------ | ----- | ---------------- |
| `200` | Traitée, ou déjà reçue (même `notificationId`) | OK |
| `409` / `503` | Problème temporaire | **Rejouée** toutes les 5 min |
| `401` / `422` | Secret invalide / corps invalide | Abandon (journalisé) |

> Tant que ce point d'entrée n'existe pas chez Quitus, GIE garde les notifications en file
> (Quitus injoignable / 503) et les enverra dès qu'il répondra. Un `404` serait en revanche abandonné :
> merci de répondre `503` si le point d'entrée est déployé mais désactivé.

### 6.3 Quitus → GIE : société supprimée dans Quitus (**comportement modifié**)

Le point d'entrée existant ne change pas de forme, mais **GIE ne supprime plus l'entreprise** :

`POST {GIE_API_URL}/internal/quitus/companies/archive`
Header : `X-Gie-Quitus-Ingest-Secret: <secret>`

```json
{
  "quitusSocieteIds": ["soc_MERE", "soc_TOGO", "soc_KENYA"],
  "reason": "deleted_on_quitus"
}
```

Attendu de Quitus :

1. Supprimer la société **et ses sociétés filles** chez Quitus (cascade côté Quitus).
2. Appeler GIE **une fois**, avec la société et toutes ses filles dans `quitusSocieteIds`.
3. Réessayer en cas d'échec réseau / `5xx` (même backoff que le lien).

Ce que fait GIE pour chaque identifiant reçu :

- l'entité GIE **reste active** (comptes, RH, données conservés) ;
- l'offre Quitus est retirée, le lien `quitusSocieteId` effacé, le module **Finances** désactivé ;
- l'entité est marquée « supprimée côté Quitus » : GIE **ne renverra plus de demande automatique** (section 3)
  pour elle, même lors d'une synchronisation du siège. Seule une réactivation manuelle par le siège la relance ;
- les envois en attente vers cette société (tiers, factures) sont abandonnés ;
- notification dans l'application GIE de l'administrateur de l'entité, de l'administrateur du siège
  et des super-administrateurs GIE.

Réponse GIE :

```json
{
  "etat": "offre_quitus_retiree",
  "archived": [{ "companyId": 17, "name": "KP PAY TOGO", "quitusSocieteId": "soc_TOGO" }],
  "skipped": [{ "quitusSocieteId": "soc_INCONNUE", "reason": "not_found" }]
}
```

`skipped` / `not_found` : aucune entité GIE active n'est reliée à cette société (déjà traitée ou supprimée côté GIE) — rien à rejouer.

> ⚠️ **Changement de contrat** : jusqu'ici, cet appel supprimait aussi l'entreprise dans GIE.
> Ce n'est plus le cas. Si Quitus utilisait cet appel pour une simple **suspension** temporaire,
> il ne doit plus l'utiliser pour ça (il retire l'offre Quitus et Finances côté GIE).

### 6.4 Cas particuliers

- **Entité supprimée dans GIE puis société supprimée dans Quitus** : l'appel `archive` répond `skipped / not_found`. Normal.
- **Demande de création en attente** : si une entité est supprimée dans GIE avant que sa demande (section 3)
  soit partie, GIE l'abandonne ; Quitus ne recevra pas de demande pour une entité supprimée.
- **Suppression d'un siège dans GIE** : toutes ses mères, filiales directes et filiales des mères sont supprimées
  dans GIE ; Quitus reçoit une seule notification avec toute la cascade reliée.

### 6.5 Demande de modules complémentaires depuis GIE (nouveau)

Une entreprise GIE + Quitus voit dans GIE la **même** liste de modules manquants que dans Quitus
(GIE se synchronise sur `GET /societes/{id}/gie` → `gie_modules` à chaque ouverture de l'écran).
Elle peut demander des modules depuis GIE : la demande est envoyée à Quitus via le même point
d'entrée de notifications, avec un nouvel événement :

```json
{
  "notificationId": "modules_demandes_gie:42",
  "evenement": "modules_demandes_gie",
  "gieCompanyId": "17",
  "quitusSocieteId": "soc_TOGO",
  "companyName": "KP PAY TOGO",
  "modules": ["stock", "crm"],
  "modulesActifs": ["rh", "finance"],
  "demandePar": "Awa Koné",
  "demandeLe": "2026-12-24T10:00:00.000Z"
}
```

Attendu côté Quitus :

- créer une demande de modules pour la société (même file que les demandes faites dans Quitus), idempotente sur `notificationId` ;
- à la validation, ajouter les modules au contrat : ils remontent dans `gie_modules`, GIE les active
  à la synchronisation suivante et clôt la demande automatiquement ;
- en cas de refus, aucun retour n'est requis pour l'instant (la demande reste « en attente » côté GIE).

GIE ne valide **jamais** ces demandes lui-même (la synchro Quitus écraserait les modules).
Tant que Quitus ne gère pas l'événement, il répond `200` et l'ignore (section 6) : la demande reste en attente.

---

## 7. Quitus → GIE : mère ou filiale créée dans Quitus

Le sens inverse de la section 3 : une mère ou une filiale créée **dans Quitus** sous une société déjà
reliée à GIE est créée tout de suite dans GIE, sans passer par la file « En examen » du super-admin.

```
POST {GIE_API}/api/internal/quitus/applications
X-Gie-Quitus-Ingest-Secret: <QUITUS_INGEST_SECRET>
Content-Type: application/json
```

### 7.1 Corps attendu

```json
{
  "autoApprove": true,
  "companyType": "subsidiary",
  "quitusSocieteId": "soc_BENIN",
  "parentQuitusSocieteId": "soc_TOGO",
  "companyName": "KP PAY BENIN",
  "contactName": "Koffi Mensah",
  "contactEmail": "admin@kppay.bj",
  "country": "BJ",
  "city": "Cotonou",
  "address": "Rue 12",
  "companyPhone": "+22990000000",
  "taxId": "IFU123456",
  "gieModules": ["rh", "finances"]
}
```

| Champ | Obligatoire | Règle |
|---|---|---|
| `autoApprove` | Oui | Doit valoir `true` ; sinon la requête suit le circuit « demande à examiner » classique |
| `companyType` | Oui | `mother` ou `subsidiary` (alias `organizationType`) |
| `quitusSocieteId` | Oui | Société Quitus créée (alias `companyId`), 80 caractères max |
| `parentQuitusSocieteId` | Oui | Société Quitus du parent ; GIE retrouve lui-même l'entreprise parente |
| `companyName` | Oui | Alias `legalName`, 160 caractères max |
| `contactEmail` | Oui | E-mail valide de l'administrateur de l'entité |
| `contactName` | Non | Par défaut : `companyName` |
| `gieModules` | Non | Alias `modules` : modules GIE à activer |
| `country` / `countryCode`, `city`, `address`, `companyPhone` / `phone`, `taxId` | Non | Fiche entreprise |

### 7.2 Traitement côté GIE

1. **Idempotence** : si une entreprise GIE est déjà reliée à `quitusSocieteId`, GIE répond `200`
   `deja_connue` avec son identifiant, sans rien créer.
2. Le parent est l'entreprise GIE reliée à `parentQuitusSocieteId` : il doit exister, être actif et
   être relié à **cette** société Quitus.
3. Création de l'entité sous ce parent, avec l'offre Quitus active, et de son administrateur
   (`contactEmail`).
4. Le lien GIE ↔ Quitus est posé immédiatement : aucun callback `companies/link` n'est nécessaire.
5. GIE envoie son propre e-mail « Définir mon mot de passe » (lien valable 7 jours). Quitus envoie le
   sien pour l'accès Quitus : l'administrateur reçoit donc deux e-mails au total. Un échec d'envoi
   ne défait pas la création.

### 7.3 Réponses

| Statut | Corps | Action Quitus |
|---|---|---|
| `201` | `{ "etat": "creee", "gieCompanyId": "42", "companyId": 42 }` | Terminé |
| `200` | `{ "etat": "deja_connue", "gieCompanyId": "42", "companyId": 42 }` | Terminé (rejeu) |
| `409` `parent_non_relie` | Parent introuvable ou relié à une autre société Quitus | **Relancer plus tard** |
| `422` `parent_suspendu` | Parent suspendu dans GIE | Ne pas relancer |
| `422` `email_deja_utilise` | L'e-mail a déjà un compte GIE actif | Ne pas relancer ; choisir un autre e-mail |
| `400` `type_invalide`, `champs_requis`, `email_invalide` | Données invalides | Ne pas relancer |
| `401` / `503` | Secret invalide / ingest désactivé côté GIE | Vérifier la configuration |

Les erreurs renvoient `{ "message": "...", "code": "..." }`.

---

## 8. Vérification préalable de l'e-mail administrateur

Un compte (GIE ou Quitus) ne sert qu'une seule entreprise. Avant de créer une mère ou une filiale,
chaque plateforme vérifie donc que l'e-mail de l'administrateur est libre **chez l'autre**.

### 8.1 Quitus interroge GIE

```
GET {GIE_API}/api/internal/quitus/email-disponible?email=admin@kppay.bj
X-Gie-Quitus-Ingest-Secret: <QUITUS_INGEST_SECRET>
```

Réponse `200` : `{ "email": "admin@kppay.bj", "disponible": true }`.

`disponible: false` signifie que l'e-mail appartient à un compte GIE actif rattaché à une entreprise
existante. Un compte désactivé, ou rattaché à une entreprise supprimée, est considéré comme libre
(il sera réutilisé). Un compte de l'équipe GIE répond toujours `disponible: false`, même désactivé.
`400` si `email` est absent.

### 8.2 GIE interroge Quitus (point d'entrée à exposer par Quitus)

```
GET {QUITUS_API}/api/plateforme/internal/gie/email-disponible?email=admin@kppay.bj
X-Gie-Quitus-Ingest-Secret: <QUITUS_INGEST_SECRET>
```

Réponse attendue : `{ "disponible": true | false }`.

Côté GIE, lors de la création d'une mère ou d'une filiale sous un parent ayant l'offre Quitus :

- `disponible: false` → création refusée (`422` « Cet e-mail a déjà un compte Quitus ») ;
- Quitus injoignable, réponse non `2xx` ou sans booléen `disponible` → création refusée (`503`),
  rien n'est créé ;
- `disponible: true` → création, puis demande de société Quitus (section 3).

Le même contrôle est rejoué lorsqu'un login administrateur est **corrigé** après création.
Le contrat de mise à jour côté Quitus est dans [`QUITUS_CHANGEMENT_EMAIL_ADMIN.md`](./QUITUS_CHANGEMENT_EMAIL_ADMIN.md).

---

## 9. Checklist Quitus

Création depuis Quitus et vérification des e-mails (sections 7 et 8) :

- [ ] Appel `POST /api/internal/quitus/applications` avec `autoApprove: true` à la création d'une mère / filiale dans Quitus.
- [ ] Relance sur `409 parent_non_relie` uniquement ; arrêt sur les autres `4xx`.
- [ ] Appel `GET /api/internal/quitus/email-disponible` avant de créer l'administrateur côté Quitus.
- [ ] Point d'entrée `GET /api/plateforme/internal/gie/email-disponible` exposé par Quitus (secret partagé).
- [ ] Point d'entrée `POST /api/plateforme/internal/gie/administrateurs/email` (voir [`QUITUS_CHANGEMENT_EMAIL_ADMIN.md`](./QUITUS_CHANGEMENT_EMAIL_ADMIN.md)).

Demandes venant de GIE (sections 3 à 6) :

- [ ] Événement `modules_demandes_gie` (6.5) : création de la demande de modules, idempotente sur `notificationId`.

- [ ] `POST /api/plateforme/internal/gie/demandes` accepte les nouveaux champs (`parent*`, `groupe*`, `autoApprove`).
- [ ] Contrôle : `parentQuitusSocieteId` existe, est actif et est lié à `parentGieCompanyId`.
- [ ] `autoApprove: true` → création immédiate, sans file manuelle.
- [ ] Rattachement de la nouvelle société au groupe Quitus du parent, avec héritage de l'abonnement.
- [ ] Création et invitation de l'administrateur (`contactEmail`).
- [ ] Idempotence sur `gieCompanyId` (`deja_connue` + même `quitusSocieteId`).
- [ ] Codes de réponse conformes à la section 3.3 (`409`/`503` pour le temporaire uniquement).
- [ ] Callback `POST /internal/quitus/companies/link` avec retry.
- [ ] Même `QUITUS_INGEST_SECRET` configuré des deux côtés et URL GIE renseignée.
- [ ] Test de bout en bout en recette : siège relié → création d'une mère → création d'une filiale de cette mère → filiale directe du siège.

Suppressions et notifications (section 6) :

- [ ] Nouveau point d'entrée `POST /api/plateforme/internal/gie/notifications` (secret partagé), idempotent sur `notificationId`.
- [ ] `entite_supprimee_gie` : notification aux administrateurs Quitus, **aucune suppression** automatique.
- [ ] Réponse `503` (et non `404`) tant que le point d'entrée est déployé mais pas activé.
- [ ] Suppression d'une société Quitus → suppression de ses sociétés filles côté Quitus.
- [ ] Un seul appel `POST /internal/quitus/companies/archive` avec la société **et** ses filles, avec retry.
- [ ] Ne plus utiliser `archive` pour une simple suspension (GIE retire l'offre Quitus et Finances).
- [ ] Après une suppression, une nouvelle demande pour le même `gieCompanyId` crée une **nouvelle** société.
- [ ] Recette : suppression d'une mère dans GIE → notification reçue par Quitus, rien supprimé dans Quitus ;
      suppression d'une filiale dans Quitus → entité GIE active sans Finances, notifications GIE reçues.

---

## 10. Suivi côté GIE

- Statut visible dans GIE : colonne « Quitus » de la vue groupe (RH), et carte « Connexion Quitus » de la fiche entreprise
  (Relié / En attente / Supprimée côté Quitus, nombre de tentatives en file, dernière erreur, bouton « Réactiver Quitus »).
- Notifications dans l'application (cloche) pour les administrateurs concernés et les super-administrateurs GIE.
- Journal d'activité GIE :
  - `subsidiary_quitus_requested` à chaque demande envoyée ;
  - `company_quitus_removed_from_quitus` quand Quitus supprime une société ;
  - `subsidiary_quitus_reactivated` quand le siège réactive Quitus sur une entité ;
  - `subsidiary_deleted` lors d'une suppression dans GIE (avec le nombre d'entités rattachées).
