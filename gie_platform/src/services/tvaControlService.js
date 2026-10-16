import { API_BASE_URL } from "./dataConfig";

async function handleResponse(res) {
  if (!res.ok) {
    const body = await res.json().catch(() => ({ message: "Erreur API" }));
    const error = new Error(body.message || "Erreur API");
    error.errors = Array.isArray(body.errors) ? body.errors : [];
    throw error;
  }
  return res.json();
}

/**
 * @param {{ periode?: "mois"|"trimestre"|"annee", annee?: number, mois?: number, trimestre?: number, consolide?: boolean }} params
 */
export async function getTvaControl(companyId, params = {}) {
  const qs = new URLSearchParams();
  if (params.periode) qs.set("periode", params.periode);
  if (params.annee) qs.set("annee", String(params.annee));
  if (params.mois) qs.set("mois", String(params.mois));
  if (params.trimestre) qs.set("trimestre", String(params.trimestre));
  if (params.consolide === false) qs.set("consolide", "0");
  const query = qs.toString();
  const res = await fetch(
    `${API_BASE_URL}/admin/companies/${companyId}/tva${query ? `?${query}` : ""}`,
  );
  return handleResponse(res);
}

/** @returns {Promise<{ imported: number, skipped: Array<{line, emetteur, numero}> }>} */
export async function importFacturesRecues(companyId, { rows, entityId = null }) {
  const res = await fetch(`${API_BASE_URL}/admin/companies/${companyId}/factures-recues/import`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ rows, entityId }),
  });
  return handleResponse(res);
}

/** @returns {Promise<{ name: string, type: string, url: string }>} justificatif en data URL */
export async function getFactureRecueFichier(companyId, factureId) {
  const res = await fetch(
    `${API_BASE_URL}/admin/companies/${companyId}/factures-recues/${factureId}/fichier`,
  );
  return handleResponse(res);
}

export async function deleteFactureRecue(companyId, factureId) {
  const res = await fetch(
    `${API_BASE_URL}/admin/companies/${companyId}/factures-recues/${factureId}`,
    { method: "DELETE" },
  );
  return handleResponse(res);
}
