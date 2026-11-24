# Scénario démo 30 min — 2 portails

Portails présentés : **entreprise (RH / back-office)** et **employé**.  
Le super-admin (`/login`) n’est **pas** dans le parcours démo prospects.

## Prérequis

- URL démo (Vercel) **ou** local : front `http://localhost:5173` + API `http://localhost:3001`
- Base démo à jour : `npm run demo:reset` dans `gie_api` (seed + paie).  
  Sur Vercel, le push **ne suffit pas** — voir [`DEPLOY_DEMO.md`](./DEPLOY_DEMO.md) (`POST /api/demo/reset` ou CLI `DATABASE_URL`).
- Connexion démo : **`/connexxionn`**

| Rôle | Identifiants | Destination |
|------|--------------|-------------|
| Entreprise | `admin` / `admin123` | Dashboard / RH |
| Employé | `employe` / `employe123` | `/mon-espace` |

---

## Timing (≈ 30 min)

### 0 — Accroche (2 min)

- Ouvrir `/connexxionn`
- Montrer les 2 comptes rapides (Entreprise / Employé)
- Message : « deux espaces liés : back-office RH et portail collaborateur »

### 1 — Portail entreprise (18 min)

**Connexion** : Entreprise → `admin` / `admin123`

| Min | Module | Actions à montrer |
|-----|--------|-------------------|
| 0–3 | **RH — Tableau de bord** | Vue d’ensemble, navigation sidebar |
| 3–7 | **RH — Employés** | Liste → ouvrir une fiche → mention départements / paie |
| 7–10 | **RH — Congés** | Liste des demandes (validation côté admin) |
| 10–13 | **CRM** | Liste clients → fiche (Romuald / Sinotech) → factures liées |
| 13–15 | **CRM — Groupes** | Groupe VIP / A → membres + bouton « Ajouter un client » |
| 15–17 | **Factures** | Gérer les factures → ouvrir / prévisualiser une facture |
| 17–20 | **Projets** | Liste → ouvrir un projet (ex. Adoddle) → Kanban, ouvrir une tâche |

*Éviter de démontrer* : Finances, Statistiques, Fournisseurs / Étiquettes / Rendement, Abonnement / Note de crédit, Configurations produits : ces écrans sont visibles mais affichent « Bientôt disponible » (module en cours de développement). Formations RH idem.

### 2 — Portail employé (8 min)

**Déconnexion** puis **Employé** : `employe` / `employe123`

| Min | Écran | Actions |
|-----|-------|---------|
| 0–2 | Accueil `/mon-espace` | Profil collaborateur |
| 2–5 | **Mes congés** | Liste + éventuellement nouvelle demande |
| 5–7 | **Mes bulletins** | Consulter un bulletin |
| 7–8 | Retour | Souligner le lien avec la RH entreprise (mêmes données) |

*Note* : l’entrée **Mes formations** est masquée (stub).

### 3 — Clôture (2 min)

- Récap : RH opérationnelle + CRM/factures/projets pour le cycle commercial
- Modules encore en construction : produits complets, finances, stats
- Q&R

---

## Checklist avant présentation

- [ ] Déploiement Vercel Ready **puis** `demo:reset` (HTTP ou CLI) — clients, factures, **projets** visibles
- [ ] Login entreprise + employé OK sur `/connexxionn`
- [ ] Sidebar complète : modules cochés en super-admin = entrées visibles (Finances et Statistiques en « Bientôt disponible »)
- [ ] Parcours Adoddle / Romuald fumé une fois à froid

## Notes orateur

- Ne pas promettre la boîte de réception projets comme chat temps réel.
- Produits : UI catalogue/stocks possible si le prospect insiste, mais préciser « en cours de branchement API ».
- Super-admin : uniquement si question interne GIE, hors script prospects.
