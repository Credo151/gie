/**
 * DONNÉES DE DÉMONSTRATION — module Finance (Quitus), pour présentation uniquement.
 *
 * Activation : VITE_FINANCE_DEMO=true dans gie_platform/.env (puis redémarrer Vite).
 * Sans cette variable, ce fichier n'est jamais utilisé : les vraies données Quitus s'affichent.
 *
 * Pour retirer définitivement la démo, sans aucun impact sur le reste du projet :
 *   1. supprimer ce fichier ;
 *   2. dans services/quitusService.js, supprimer l'import `financeDemo` et les 4 lignes
 *      `if (FINANCE_DEMO) …` (repérées par le commentaire « DÉMO FINANCE ») ;
 *   3. retirer VITE_FINANCE_DEMO du .env.
 *
 * Les objets ci-dessous reproduisent exactement le contrat de l'API Quitus
 * (societes, exercices, resume-gie, resume-gie-tiers) : brancher les vraies données
 * ne demande aucun changement dans les pages.
 */

export const FINANCE_DEMO = import.meta.env.VITE_FINANCE_DEMO === "true";

const SOCIETE = {
  id: "demo-quitus-kpolygone",
  legal_name: "K-POLYGONE GROUP",
  currency_code: "XOF",
};

const EXERCICES = [
  {
    id: "demo-ex-2026",
    label: "Exercice 2026",
    starts_on: "2026-01-01",
    ends_on: "2026-12-31",
    status: "open",
  },
  {
    id: "demo-ex-2025",
    label: "Exercice 2025",
    starts_on: "2025-01-01",
    ends_on: "2025-12-31",
    status: "closed",
  },
];

/** [code, nom, nous_doit (créance), on_lui_doit (avoir / dette)] — exercice en cours. */
const CLIENTS_BASE = [
  ["C-0001", "SOGEA Bénin SARL", 18450000, 0],
  ["C-0002", "Pharmacie Étoile du Sud", 6280000, 0],
  ["C-0003", "Groupe Horizon Togo", 12900000, 0],
  ["C-0004", "Hôtel Ledger Plaza", 9750000, 450000],
  ["C-0005", "Transports Kokou & Fils", 3120000, 0],
  ["C-0006", "Cabinet Adjovi Conseil", 2640000, 0],
  ["C-0007", "Boulangerie Le Fournil", 1150000, 0],
  ["C-0008", "École Les Palmiers", 4380000, 0],
  ["C-0009", "Mairie de Calavi", 22000000, 0],
  ["C-0010", "Supermarché Cotonou Centre", 7860000, 1200000],
  ["C-0011", "Clinique Sainte-Marie", 5400000, 0],
  ["C-0012", "Agence Voyages Sahel", 0, 380000],
];

/** [code, nom, nous_doit (avance), on_lui_doit (dette)] — exercice en cours. */
const FOURNISSEURS_BASE = [
  ["F-0001", "Bénin Matériaux SA", 0, 14200000],
  ["F-0002", "Société Béninoise d'Énergie", 0, 2350000],
  ["F-0003", "Lomé Logistique", 0, 6800000],
  ["F-0004", "Papeterie Moderne", 0, 780000],
  ["F-0005", "Informatique Express", 0, 5400000],
  ["F-0006", "Cabinet Fiduciaire Atlantique", 0, 1950000],
  ["F-0007", "Sodexa Restauration", 650000, 0],
  ["F-0008", "Assurances Union", 0, 3600000],
  ["F-0009", "Orange Business Services", 0, 1240000],
  ["F-0010", "Imprimerie du Golfe", 300000, 1100000],
];

/** Chaque exercice : facteur d'échelle des soldes + chiffres clés propres. */
const DONNEES_EXERCICES = {
  "demo-ex-2026": {
    exercice: "2026",
    periode: { debut: "2026-01-01", fin: "2026-12-31" },
    facteur: 1,
    ca_ht: 248600000,
    resultat: 41350000,
    solde_tresorerie: 56780000,
  },
  "demo-ex-2025": {
    exercice: "2025",
    periode: { debut: "2025-01-01", fin: "2025-12-31" },
    facteur: 0.76,
    ca_ht: 196400000,
    resultat: 28900000,
    solde_tresorerie: 38250000,
  },
};

function exerciceCourant(exerciceId) {
  return DONNEES_EXERCICES[exerciceId] || DONNEES_EXERCICES["demo-ex-2026"];
}

function idExercice(exerciceId) {
  return DONNEES_EXERCICES[exerciceId] ? exerciceId : "demo-ex-2026";
}

function mettreALechelle(lignes, facteur) {
  return lignes.map(([code, nom, nous, eux]) => ({
    code,
    nom,
    nous_doit: Math.round((nous * facteur) / 10000) * 10000,
    on_lui_doit: Math.round((eux * facteur) / 10000) * 10000,
  }));
}

function somme(lignes, cle) {
  return lignes.reduce((total, ligne) => total + (Number(ligne[cle]) || 0), 0);
}

export function demoSocietes() {
  return Promise.resolve([SOCIETE]);
}

export function demoExercices() {
  return Promise.resolve(EXERCICES);
}

export function demoResume(exerciceId) {
  const ex = exerciceCourant(exerciceId);
  const clients = mettreALechelle(CLIENTS_BASE, ex.facteur);
  const fournisseurs = mettreALechelle(FOURNISSEURS_BASE, ex.facteur);
  return Promise.resolve({
    societe: SOCIETE.legal_name,
    devise: SOCIETE.currency_code,
    exercice: ex.exercice,
    exercice_id: idExercice(exerciceId),
    periode: ex.periode,
    ca_ht: ex.ca_ht,
    resultat: ex.resultat,
    solde_tresorerie: ex.solde_tresorerie,
    // Cohérent avec les pages Clients / Fournisseurs.
    creances_clients: somme(clients, "nous_doit"),
    dettes_fournisseurs: somme(fournisseurs, "on_lui_doit"),
    maj_le: new Date().toISOString(),
  });
}

export function demoTiers(exerciceId) {
  const ex = exerciceCourant(exerciceId);
  return Promise.resolve({
    societe: SOCIETE.legal_name,
    devise: SOCIETE.currency_code,
    exercice: ex.exercice,
    exercice_id: idExercice(exerciceId),
    periode: ex.periode,
    clients: mettreALechelle(CLIENTS_BASE, ex.facteur),
    fournisseurs: mettreALechelle(FOURNISSEURS_BASE, ex.facteur),
    maj_le: new Date().toISOString(),
  });
}
