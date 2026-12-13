import { API_BASE_URL, USE_MOCK_JSON } from "./dataConfig";
import { subsidiaryAwareHeaders } from "./subsidiaryContext";

const MOIS_COURTS = [
  "janv.", "févr.", "mars", "avr.", "mai", "juin",
  "juil.", "août", "sept.", "oct.", "nov.", "déc.",
];

/** Résumé à zéro — mode démonstration sans API. */
export function resumeVide() {
  const carte = (id, title, value, subtitle, cible) => ({ id, title, value, subtitle, cible });
  return {
    devise: "XOF",
    deviseLabel: "FCFA",
    annee: String(new Date().getFullYear()),
    cartes: [
      carte("ca", "Chiffre d'affaires", "0 FCFA", "Aucune facture émise", "factures"),
      carte("clients", "Clients", "0", "Aucun client", "clients"),
      carte("meres", "Entreprises mères", "0", "Aucune entreprise mère", "meres"),
      carte("filiales", "Filiales actives", "0", "Aucune filiale", "filiales"),
      carte("employees", "Employés actifs", "0", "Liste des employés", "employes"),
      carte("projets", "Projets en cours", "0", "Aucun projet", "projets"),
    ],
    graphiques: {
      chiffreAffaires: MOIS_COURTS.map((mois) => ({ mois, facture: 0, encaisse: 0 })),
      effectifs: [],
      projets: {
        parStatut: [
          { nom: "En cours", valeur: 0 },
          { nom: "En attente", valeur: 0 },
          { nom: "Terminés", valeur: 0 },
        ],
        taches: { aFaire: 0, enCours: 0, terminees: 0 },
      },
      tickets: [],
    },
    aTraiter: [],
  };
}

/**
 * Résumé du tableau de bord entreprise : cartes (CA, clients, filiales, employés,
 * projets), graphiques et points à traiter.
 * @returns {Promise<ReturnType<typeof resumeVide>>}
 */
export async function getDashboardResume() {
  if (USE_MOCK_JSON) {
    return resumeVide();
  }

  const res = await fetch(`${API_BASE_URL}/dashboard/resume`, {
    credentials: "include",
    headers: {
      "X-Requested-With": "XMLHttpRequest",
      ...subsidiaryAwareHeaders(),
    },
  });

  if (!res.ok) {
    const error = await res
      .json()
      .catch(() => ({ message: "Erreur API dashboard" }));
    throw new Error(error.message || "Erreur API dashboard");
  }

  return res.json();
}
