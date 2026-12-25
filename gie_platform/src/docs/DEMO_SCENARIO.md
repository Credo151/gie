# Scénario de démonstration — 30 min, 2 portails

Portails présentés : **espace entreprise** (back-office RH et commercial) et **portail employé**.
Le portail super-admin (`/super-admin`) n'est **pas** dans le parcours prospects.

## Prérequis

- URL de démo (Vercel) **ou** en local : front `http://localhost:5173` + API `http://localhost:3002`.
- Base de démo à jour : `npm run demo:reset` dans `gie_api` (seed + paie + chiffre d'affaires).
  Sur Vercel, le push **ne suffit pas** : voir [`DEPLOY_DEMO.md`](./DEPLOY_DEMO.md).
- Page de connexion : **`/connexxionn`** (boutons de connexion rapide) ou `/login`.

| Rôle | E-mail | Mot de passe | Arrivée |
|---|---|---|---|
| Entreprise | `admin@gie-platform.com` | `admin123` | Tableau de bord `/admin/dashboard` |
| Employé | `jeanne@gmail.com` | `employe123` | `/mon-espace` |

---

## Déroulé (≈ 30 min)

### 0 — Accroche (2 min)

- Ouvrir `/connexxionn` et montrer les deux connexions rapides (Entreprise / Employé).
- Message : « deux espaces reliés : le back-office de l'entreprise et le portail collaborateur, sur les mêmes données ».

### 1 — Espace entreprise (20 min)

Connexion **Entreprise**.

| Min | Module | Actions à montrer |
|---|---|---|
| 0–2 | **Tableau de bord** | Cartes, graphiques, points à traiter |
| 2–6 | **RH — Employés** | Liste → fiche employé (infos, documents, salaire) |
| 6–8 | **RH — Congés** | Valider une demande en attente (elle apparaîtra côté employé) |
| 8–10 | **RH — Paie** | Bulletins du mois → aperçu PDF |
| 10–12 | **CRM** | Liste clients → fiche (ex. Romuald / Sinotech) → factures liées ; groupes clients |
| 12–15 | **Facturation** | Créer une facture depuis le catalogue produits → aperçu PDF → enregistrer un encaissement (le solde et le statut se mettent à jour) |
| 15–17 | **Produits** | Catalogue, entrepôts et stock, transfert entre entrepôts |
| 17–19 | **Projets** | Projet « Adoddle » → tableau Kanban → ouvrir une tâche, messagerie du projet |
| 19–20 | **Administrations** | Contrats et agenda |

*À éviter* (écrans « Bientôt disponible » ou incomplets) : Statistiques, Formations,
Fournisseurs / Étiquettes / Rendement / Configurations produits, Bons de commande (interface sans
enregistrement), sous-pages Impôts autres que charges sociales et impôts sur salaires, états
comptables. Le module **Comptabilité / Finance** lit Quitus : ne le montrer que si la société démo
est reliée à un dossier Quitus, ou si le front a été construit avec `VITE_FINANCE_DEMO=true`
(données fictives).

### 2 — Portail employé (6 min)

Déconnexion puis **Employé**.

| Min | Écran | Actions |
|---|---|---|
| 0–1 | Accueil `/mon-espace` | Profil collaborateur |
| 1–3 | **Mes congés** | Voir la demande validée côté entreprise ; soldes ; nouvelle demande |
| 3–4 | **Mes bulletins** | Consulter et télécharger un bulletin |
| 4–6 | **Mes projets** | Faire avancer une tâche, envoyer un message ; notifications |

*Note* : l'entrée **Mes formations** affiche « Bientôt disponible ».

### 3 — Clôture (2 min)

- Récapitulatif : RH et paie opérationnelles, cycle commercial complet (CRM → facture → encaissement),
  stocks, projets collaboratifs avec l'employé, offre GIE + Quitus pour la comptabilité.
- À venir : statistiques, formations, fournisseurs et bons de commande.
- Questions / réponses.

---

## Checklist avant présentation

- [ ] Déploiement Vercel « Ready » **puis** `demo:reset` (HTTP ou CLI).
- [ ] Connexion entreprise et employé OK sur `/connexxionn`.
- [ ] Données visibles : clients, factures, produits, projet Adoddle, bulletins de paie.
- [ ] Une demande de congé « En attente » disponible pour la validation en direct.
- [ ] Parcours répété une fois à froid.

## Notes pour l'orateur

- La messagerie des projets n'est pas un chat temps réel (rafraîchissement à l'ouverture et périodique).
- Le paiement en ligne d'une facture (lien de paiement) dépend de la passerelle configurée : en démo,
  préférer l'encaissement manuel.
- Super-admin : uniquement en réponse à une question interne GIE, hors script prospects.
