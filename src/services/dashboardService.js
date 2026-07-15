import { API_BASE_URL, USE_MOCK_JSON } from "./dataConfig";

/**
 * Charge les stats du dashboard depuis JSON (dev) ou API (prod).
 * @returns {Promise<Array>} Liste { title, value, subtitle, iconKey }
 */
export async function getDashboardStats() {
  if (USE_MOCK_JSON) {
    const res = await fetch("/data/dashboard.json");
    if (!res.ok) throw new Error("Impossible de charger les stats");
    return res.json();
  }

  const token = localStorage.getItem("authToken");
  const res = await fetch(`${API_BASE_URL}/dashboard/stats`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) throw new Error("Erreur API dashboard");
  return res.json();
}
