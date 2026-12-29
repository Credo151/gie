# Cartographie des rôles et permissions — espace entreprise

Document de référence pour le groupe : siège, entreprises mères et filiales.
Il ne concerne pas l’administration GIE.

## Vocabulaire

| Terme | Sens |
|---|---|
| PDG | Administrateur principal du compte siège |
| Admin secondaire | Second administrateur du groupe, mêmes droits que le PDG sauf les droits sensibles |
| Nomination | Attribution, par le siège, d’un rôle de groupe, d’un périmètre et de permissions |
| Périmètre | Entités que la personne peut ouvrir : un pays, plusieurs pays, ou tout le groupe |
| Responsable | Collaborateur créé dans un pays, avec des fonctions limitées |
| Consultation | Lecture seule |
| Modification | Lecture et écriture |

Niveaux déjà utilisés par l’application : `none`, `read`, `write`.

Modules : Ressources humaines, CRM, Facturation, Gestion produits, Gestion projets, Gestion financière, Statistiques, Administrations, Paramètres.

## Droits sensibles réservés au PDG

- Nommer ou retirer l’admin secondaire.
- Supprimer une entreprise mère ou une filiale.
- Changer l’offre, les modules souscrits ou la facturation du groupe.
- Transférer la propriété du compte siège.

## Rôles

| Rôle | Périmètre | Droits |
|---|---|---|
| PDG | Tout le groupe | Tout, y compris les droits sensibles |
| Admin secondaire | Tout le groupe | Comme le PDG, sauf les droits sensibles |
| Assistant du PDG | Ce que le PDG lui confie | Prépare et agit, surtout sur les documents. Aucune approbation obligatoire pour l’instant |
| Directeur exécutif | Tout le groupe si aucun périmètre n’est assigné, sinon le périmètre assigné | Consulte et modifie tous les modules de ce périmètre |
| Directeur régional | Plusieurs pays assignés | Consulte et modifie tous les modules, et les paramètres nécessaires de ces pays. Crée les responsables de ces pays |
| Directeur de pays | Un pays assigné | Consulte et modifie tous les modules, et les paramètres nécessaires de ce pays. Crée les responsables de ce pays |
| Directeur de fonction | Son pays, plus les pays assignés | Son domaine. Domaines : financier, opérations, programmes, technologies, commercial, projets, autre |
| Responsable | Le pays où il est créé | Les fonctions que son directeur lui assigne |
| Employé | Son poste | Ses tâches et missions |

## Règles

1. Par défaut, aucun accès. Une permission absente vaut `none`.
2. Le PDG et l’admin secondaire créent les directeurs. Seul le PDG nomme ou retire l’admin secondaire.
3. Un directeur de pays reçoit exactement un pays. Un directeur régional en reçoit plusieurs.
4. Un directeur de pays ou régional consulte et modifie, y compris la paie et les salaires. Il ne dispose pas des droits du siège.
5. Un responsable est créé dans un pays et reste sur ce pays.
6. Une personne peut cumuler son poste local et une nomination. Les droits de consultation s’ajoutent. Les droits de gestion restent ceux du poste local et de la nomination.
7. Un module non activé dans une entité n’est pas ouvert, même si le rôle le prévoit.
8. L’e-mail de connexion d’un compte administrateur déjà en service ne se change plus.
9. Le droit réel est l’intersection du rôle, du périmètre et des permissions assignées.

## Cas de validation

| Cas | Réponse attendue |
|---|---|
| PDG | Gère le groupe et peut exercer les droits sensibles |
| Admin secondaire | Gère le groupe ; la suppression d’une filiale est refusée |
| Directeur de pays du Togo | Ouvre les entités du Togo, pas celles du Bénin |
| Directeur régional Bénin + Togo | Ouvre les entités de ces deux pays |
| Directeur exécutif sans périmètre | Voit tout le groupe |
| Comptable du Togo avec vue finances Bénin | Garde le Togo et consulte les finances du Bénin |
| Responsable créé au Togo | Reste limité au Togo et aux fonctions assignées |
| Compte administrateur déjà connecté | Son e-mail de connexion ne peut plus être modifié |

## En place

- Utilisateurs et rôles de groupe dans Organisation, hors Paramètres. Les directeurs et responsables apparaissent dans la liste des comptes, avec leur périmètre.
- Périmètre calculé sur le rôle et le compte.
- Droits sensibles refusés à l’admin secondaire, sauf le transfert de propriété du compte siège : aucun écran ni aucune route n’existe encore pour ce transfert.
- Permissions réglables au moment de la nomination.
- Cartographie depuis la fiche employé : l’administration du siège et les autres administrateurs assignent une fonction, une tâche ou une mission. L’employé est notifié dans son espace, voit ce qui lui est confié et en fait avancer le statut.

## Pas encore branché

- Transfert de propriété du compte siège.
