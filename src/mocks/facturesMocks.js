// ===================================================
// facturesMocks.js - Données de simulation pour le menu Gestions Factures
// ===================================================

/** Liste des factures (ListInvoices) */
export const MOCK_FACTURES = [
    { id: 1, nom: "Facture01", facture: "1001", client: "Muriel Points", date: "08-12-2025", total: "300 000 FCFA", statut: "Payé" },
    { id: 2, nom: "Facture02", facture: "1002", client: "Jean Dupont", date: "09-12-2025", total: "250 000 FCFA", statut: "En attente" },
    { id: 3, nom: "Facture03", facture: "1003", client: "Alice Martin", date: "10-12-2025", total: "450 000 FCFA", statut: "Payé" },
    { id: 4, nom: "Facture04", facture: "1004", client: "Sophie Dubois", date: "11-12-2025", total: "150 000 FCFA", statut: "Payé" },
    { id: 5, nom: "Facture05", facture: "1005", client: "Pierre Noir", date: "12-12-2025", total: "500 000 FCFA", statut: "Refusée" },
    { id: 6, nom: "Facture06", facture: "1006", client: "Marc Leroy", date: "13-12-2025", total: "320 000 FCFA", statut: "En attente" },
    { id: 7, nom: "Facture07", facture: "1007", client: "Clara Brousseau", date: "14-12-2025", total: "275 000 FCFA", statut: "Payé" },
    { id: 8, nom: "Facture08", facture: "1008", client: "Lucas Petit", date: "15-12-2025", total: "600 000 FCFA", statut: "Payé" },
    { id: 9, nom: "Facture09", facture: "1009", client: "Juliette Roy", date: "16-12-2025", total: "400 000 FCFA", statut: "Payé" },
    { id: 10, nom: "Facture10", facture: "1010", client: "Antoine Martin", date: "17-12-2025", total: "350 000 FCFA", statut: "En attente" },
    { id: 11, nom: "Facture11", facture: "1011", client: "Emma Faure", date: "18-12-2025", total: "225 000 FCFA", statut: "Refusée" },
    { id: 12, nom: "Facture12", facture: "1012", client: "Guillaume Moreau", date: "19-12-2025", total: "480 000 FCFA", statut: "Refusée" },
    { id: 13, nom: "Facture13", facture: "1013", client: "Chloé Richard", date: "20-12-2025", total: "310 000 FCFA", statut: "En attente" },
];

/** Codes promotionnels */
export const MOCK_CODES_PROMO = [
    { id: 1, code: "GIE10", type: "%", valeur: "10%", conditions: "Min 20 000 FCFA", expireAt: "30/10/2025", utilisations: "18/50", statut: "Actif" },
    { id: 2, code: "VIP500", type: "Montant", valeur: "500 FCFA", conditions: "Client VIP", expireAt: "12/12/2025", utilisations: "5/5", statut: "Expiré" },
    { id: 3, code: "PROMO15", type: "%", valeur: "15%", conditions: "Commande > 50 000", expireAt: "15/01/2026", utilisations: "3/20", statut: "Actif" },
];

/** Abonnements */
export const MOCK_ABONNEMENTS = [
    { id: 1, nom: "Starter", prix: "5 000 FCFA/mois", clients: 10, statut: "Actif" },
    { id: 2, nom: "Pro", prix: "15 000 FCFA/mois", clients: 35, statut: "Actif" },
    { id: 3, nom: "Enterprise", prix: "50 000 FCFA/mois", clients: 8, statut: "Inactif" },
];

/** Notes de crédit */
export const MOCK_NOTES_CREDIT = [
    { id: 1, reference: "NC-001", facture: "1001", client: "Muriel Points", montant: "50 000 FCFA", date: "09-12-2025", statut: "Appliqué" },
    { id: 2, reference: "NC-002", facture: "1005", client: "Pierre Noir", montant: "100 000 FCFA", date: "13-12-2025", statut: "En attente" },
];
