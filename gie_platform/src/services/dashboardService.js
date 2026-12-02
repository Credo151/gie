import { API_BASE_URL, USE_MOCK_JSON } from "./dataConfig";
import { subsidiaryAwareHeaders } from "./subsidiaryContext";

/** Stats à zéro — nouvelle entreprise / modules non branchés. */
export function emptyDashboardStats() {
  return [
    {
      title: "Chiffre d'affaires global",
      value: "0 FCFA",
      subtitle: "Chiffre d'affaires global",
      iconKey: null,
    },
    {
      title: "Bénéfice net",
      value: "0 FCFA",
      subtitle: "Bénéfice net",
      iconKey: "benefice",
    },
    {
      title: "Employés actifs",
      value: "0",
      subtitle: "Liste des employés",
      iconKey: "employees",
      route: "/admin/rh/employes",
    },
    {
      title: "Filiales actives",
      value: "0",
      subtitle: "Aucune filiale",
      iconKey: null,
      route: "/admin/rh/vue-groupe",
    },
    {
      title: "Ventes du mois",
      value: "0",
      subtitle: "transactions",
      iconKey: "ventes",
    },
    {
      title: "Alertes stock",
      value: "0",
      subtitle: "produits en rupture",
      iconKey: "alertes",
    },
  ];
}

/**
 * Charge les stats du dashboard général depuis l'API (données réelles).
 * @returns {Promise<Array>}
 */
export async function getDashboardStats() {
  if (USE_MOCK_JSON) {
    return emptyDashboardStats();
  }

  const res = await fetch(`${API_BASE_URL}/dashboard/stats`, {
    headers: subsidiaryAwareHeaders(),
  });

  if (!res.ok) {
    const error = await res
      .json()
      .catch(() => ({ message: "Erreur API dashboard" }));
    throw new Error(error.message || "Erreur API dashboard");
  }

  return res.json();
}
