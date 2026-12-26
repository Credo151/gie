# Intégration GIE ↔ Quitus — changement du login administrateur

> Document à destination de l'équipe Quitus.
> Objet : ce que Quitus doit exposer pour qu'un **e-mail de connexion administrateur corrigé dans GIE**
> (siège, mère ou filiale) soit aussi mis à jour côté Quitus, avec **renvoi des accès** à la nouvelle adresse.
> Complète [`QUITUS_SYNC_MERES_FILIALES.md`](./QUITUS_SYNC_MERES_FILIALES.md) (création, vérification d'e-mail, suppressions).

---

## 1. Pourquoi ce flux

Lorsqu'une mère ou une filiale est créée avec l'offre Quitus, GIE transmet `contactEmail` :
c'est le **login administrateur** de l'entité, pas l'e-mail de contact de la fiche entreprise.

Si ce login a été saisi avec une mauvaise adresse :

1. le parent (siège ou mère) corrige le **login administrateur** dans GIE ;
2. GIE envoie un lien de confirmation à la **nouvelle** adresse ;
3. tant que cette adresse n'a pas confirmé (et, pour une correction par le parent, défini un mot de passe),
   **l'ancien login GIE reste actif** ;
4. **après confirmation dans GIE**, GIE prévient Quitus pour aligner le compte et renvoyer l'invitation.

L'e-mail de la fiche entreprise (`companyEmail`) **n'est pas** le login et **ne déclenche pas** ce flux.

Sans ce nouveau point d'entrée, Quitus continue d'envoyer les accès à l'ancienne adresse, alors que
GIE a déjà le nouveau login.

---

## 2. Configuration (inchangée)

| Paramètre | Côté GIE (`gie_api/.env`) | Côté Quitus |
| --- | --- | --- |
| URL de l'API Quitus | `QUITUS_API_URL` | — |
| Secret partagé | `QUITUS_INGEST_SECRET` | **même valeur** |

- Header : `X-Gie-Quitus-Ingest-Secret: <secret>`
- Le secret ne doit jamais transiter en query string ni apparaître dans les logs.
- Secret faux → `401`. Envoi GIE non configuré → GIE n'appelle pas Quitus et retient l'erreur en file.

---

## 3. Ce que GIE fait déjà

### 3.1 Avant d'envoyer le lien de confirmation

Si l'entité a l'offre Quitus (et n'est pas archivée côté Quitus), GIE réutilise le contrôle déjà en place :

```
GET {QUITUS_API_URL}/api/plateforme/internal/gie/email-disponible?email=nouveau.admin@exemple.bj
X-Gie-Quitus-Ingest-Secret: <QUITUS_INGEST_SECRET>
```

- `disponible: false` → GIE refuse la demande (`422`, « Cet e-mail a déjà un compte Quitus »). Aucun lien n'est envoyé.
- Quitus injoignable ou réponse illisible → GIE refuse la demande (`503`). Rien n'est modifié.
- `disponible: true` → GIE envoie le lien à la nouvelle adresse.

Ce contrôle s'applique :

- à la correction du login d'une mère / filiale par le parent ;
- au changement d'e-mail en libre-service de l'**administrateur principal** d'une entreprise reliée à Quitus.

### 3.2 Après confirmation dans GIE

GIE :

1. enregistre le nouveau login ;
2. si une demande de création Quitus (`POST .../demandes`) est encore en file côté GIE,
   met à jour `contactEmail` dans cette demande, pour ne pas recréer le compte Quitus avec l'ancienne adresse ;
3. appelle le **nouveau** point d'entrée décrit en section 4.

Un échec Quitus **ne remet pas** le login GIE à l'ancienne adresse. GIE relance plus tard (section 5).

---

## 4. Point d'entrée à exposer par Quitus

```
POST {QUITUS_API_URL}/api/plateforme/internal/gie/administrateurs/email
X-Gie-Quitus-Ingest-Secret: <QUITUS_INGEST_SECRET>
Content-Type: application/json
```

### 4.1 Corps envoyé par GIE

```json
{
  "gieCompanyId": "42",
  "quitusSocieteId": "soc-123",
  "ancienEmail": "mauvais.login@exemple.bj",
  "nouvelEmail": "admin.corrige@exemple.bj",
  "contactName": "Awa Koffi",
  "renvoyerInvitation": true,
  "notificationId": "email_admin_gie:42:admin.corrige@exemple.bj"
}
```

| Champ | Type | Obligatoire | Description |
| --- | --- | --- | --- |
| `gieCompanyId` | string | oui | Identifiant GIE de l'entité. **Clé d'idempotence** avec `nouvelEmail`. |
| `quitusSocieteId` | string | non | Société Quitus déjà liée. Peut être vide si le lien n'est pas encore posé. |
| `ancienEmail` | string | oui | Login GIE précédent (minuscules). Sert à retrouver le compte Quitus. |
| `nouvelEmail` | string | oui | Login GIE confirmé (minuscules). |
| `contactName` | string | non | Nom de l'administrateur. |
| `renvoyerInvitation` | boolean | oui | Toujours `true` dans ce flux : renvoyer les accès Quitus à `nouvelEmail`. |
| `notificationId` | string | non | Identifiant stable du même changement. Utile si Quitus journalise les événements. |

### 4.2 Traitement attendu côté Quitus

1. Authentifier le secret partagé.
2. Retrouver la société :
   - d'abord par `quitusSocieteId` s'il est fourni ;
   - sinon par le lien déjà enregistré pour `gieCompanyId`.
3. Retrouver l'administrateur de cette société. `ancienEmail` est l'indice principal.
4. Vérifier que `nouvelEmail` est libre (même règle que `email-disponible`).
5. Remplacer l'e-mail de connexion de cet administrateur par `nouvelEmail`.
6. Invalider les sessions / invitations liées à `ancienEmail`.
7. Si `renvoyerInvitation` est vrai, **envoyer une nouvelle invitation** (ou le lien d'accès) à `nouvelEmail`.
8. Ne **pas** modifier l'e-mail de contact de la fiche société, ni les autres utilisateurs.

Si la société n'est **pas encore créée** (demande encore en file d'inscriptions Quitus pour ce `gieCompanyId`) :

- mettre à jour le `contactEmail` de la demande en cours vers `nouvelEmail` ;
- répondre `200` `{ "etat": "demande_mise_a_jour" }` ;
- à la validation, inviter `nouvelEmail` (et non plus `ancienEmail`).

Si la société n'existe pas et qu'aucune demande n'est en cours : répondre `409` (GIE relancera).
Ne pas répondre `404` dans ce cas une fois le point d'entrée déployé.

### 4.3 Réponses

| Statut | Corps | Action GIE |
| --- | --- | --- |
| `200` | `{ "etat": "mis_a_jour" }` | Terminé |
| `200` | `{ "etat": "deja_a_jour" }` | Terminé (rejeu du même `gieCompanyId` + `nouvelEmail`) |
| `200` | `{ "etat": "demande_mise_a_jour" }` | Terminé : la demande d'inscription portera le nouvel e-mail |
| `409` | société / demande pas encore prête, ou conflit temporaire | **Relancer plus tard** (file GIE) |
| `422` | `{ "code": "email_deja_utilise" }` ou données invalides | Ne pas relancer. Le login GIE reste le nouveau ; un opérateur Quitus doit traiter le conflit. |
| `401` | secret invalide | Vérifier la configuration. GIE ne relance pas automatiquement. |
| `404` | route absente | GIE considère l'échec **temporaire** et relance, le temps du déploiement Quitus. |
| `503` | point d'entrée déployé mais pas activé, ou indisponible | **Relancer plus tard** |

Les erreurs renvoient `{ "message": "...", "code": "..." }`.

**Idempotence** : un second appel avec le même `gieCompanyId` et le même `nouvelEmail` doit répondre `200`
(`deja_a_jour`) sans renvoyer une invitation en double, sauf si la première invitation n'est jamais partie.

**Tant que le point d'entrée n'est pas ouvert**, répondre `503` plutôt que `404` une fois la route déployée
mais volontairement inactive. GIE rejoue `404` et `503` dans ce flux précis.

---

## 5. Relances côté GIE

GIE place l'appel en file `quitus_outbox` (`kind = email_admin_gie`) si :

- Quitus est injoignable ;
- la réponse est `404`, `409` ou `503`.

La file est relancée au démarrage de l'API puis toutes les 5 minutes.
Un nouvel appel pour la même entité **remplace** le précédent (un seul changement d'e-mail admin en attente par entreprise).

Un `422` n'est **pas** mis en file.

---

## 6. Ce que ce flux ne fait pas

- Il ne change pas l'e-mail de contact de la fiche entreprise.
- Il ne crée pas la société Quitus : la création reste `POST /api/plateforme/internal/gie/demandes`.
- Il ne s'applique pas à une entité **sans** offre Quitus, ni à une société **archivée** côté Quitus.
- Il ne s'applique pas aux gestionnaires / employés : seulement au login de l'administrateur principal.
- Il ne demande pas à Quitus d'appeler GIE en retour : le login GIE est déjà à jour après confirmation.

---

## 7. Recette proposée

1. Siège relié à Quitus, création d'une filiale avec un login volontairement faux, invitation Quitus reçue sur cette adresse.
2. Dans GIE, le parent corrige le login administrateur. Vérifier :
   - l'ancien login GIE fonctionne encore ;
   - le nouvel e-mail reçoit le lien GIE ;
   - un e-mail déjà pris sur Quitus est refusé avant l'envoi du lien.
3. Confirmer le nouveau login GIE.
4. Quitus reçoit `POST .../administrateurs/email`.
5. L'ancienne adresse ne doit plus ouvrir Quitus ; la nouvelle reçoit l'invitation / les accès.
6. Rejouer le même POST : `deja_a_jour`, pas de seconde invitation.
7. Couper le point d'entrée (ou répondre `503`) : GIE conserve le nouveau login et relance ensuite avec succès.

Cas particulier : corriger le login **avant** que Quitus n'ait créé la société.
La demande encore en file GIE part avec le nouvel `contactEmail`. Si Quitus a déjà reçu l'ancienne demande,
le POST de la section 4 doit mettre à jour cette demande (`demande_mise_a_jour`).

---

## 8. Checklist Quitus

- [ ] `GET /api/plateforme/internal/gie/email-disponible` déjà en place (prérequis, document mères / filiales).
- [ ] Nouveau `POST /api/plateforme/internal/gie/administrateurs/email` protégé par le secret partagé.
- [ ] Résolution de la société par `quitusSocieteId` puis par `gieCompanyId`.
- [ ] Mise à jour du login administrateur `ancienEmail` → `nouvelEmail`.
- [ ] Invalidation des accès liés à l'ancienne adresse.
- [ ] Renvoi de l'invitation à `nouvelEmail` quand `renvoyerInvitation` est vrai.
- [ ] Demande d'inscription encore ouverte : mise à jour de `contactEmail`, réponse `demande_mise_a_jour`.
- [ ] Idempotence sur `gieCompanyId` + `nouvelEmail` (`deja_a_jour`).
- [ ] `409` / `503` uniquement pour le temporaire ; `422` si l'e-mail est déjà pris.
- [ ] `503` (plutôt que `404`) si la route est déployée mais pas activée.
- [ ] Même `QUITUS_INGEST_SECRET` des deux côtés.
- [ ] Recette de bout en bout (section 7), y compris le rejeu et la file d'attente.

---

## 9. Suivi côté GIE

- Écran parent : fiche de la mère / filiale, champ **Login administrateur**.
- Libre-service : « Changer mon e-mail » pour l'administrateur principal.
- Journal : `subsidiary_admin_email_change_requested` puis `subsidiary_admin_email_changed`
  (ou `email_changed` en libre-service).
- En cas d'échec Quitus : log `[quitus] changement e-mail admin #<id>` et ligne en file `email_admin_gie`.
