/** Synthèse financière affichée sur la fiche groupe (démo). */
export const DEMO_GROUP_STATS = {
  wallet: "50 000 000 FCFA",
  expenses: "50 000 000 FCFA",
  totalDue: "30 000 000 FCFA",
  discount: "120",
};

export const DEMO_GROUP_INVOICES = [
  { id: "g-inv-1", facture: "FAC-G-2026-0142", date: "12/01/2026", total: "2 400 000 FCFA", statut: "En attente" },
  { id: "g-inv-2", facture: "FAC-G-2026-0098", date: "05/01/2026", total: "890 000 FCFA", statut: "Payée" },
  { id: "g-inv-3", facture: "FAC-G-2025-2210", date: "18/12/2025", total: "5 100 000 FCFA", statut: "Payée" },
];

export const DEMO_GROUP_DOCUMENTS = [
  { id: "gd1", name: "Contrat_cadre_groupe.pdf", date: "02/01/2026", type: "Contrat" },
  { id: "gd2", name: "Attestation_fiscale_2025.pdf", date: "10/01/2026", type: "Justificatif" },
  { id: "gd3", name: "Liste_mandataires_signée.pdf", date: "14/01/2026", type: "Pièce administrative" },
];
