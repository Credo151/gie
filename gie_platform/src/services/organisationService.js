import { API_BASE_URL, USE_MOCK_JSON } from "./dataConfig";

async function call(path, { method = "GET", body } = {}) {
  if (USE_MOCK_JSON) {
    if (method === "GET") return null;
    throw new Error("Les nominations nécessitent l'API.");
  }
  const res = await fetch(`${API_BASE_URL}/settings/organisation${path}`, {
    method,
    credentials: "include",
    headers: {
      "X-Requested-With": "XMLHttpRequest",
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.message || `Erreur API (${res.status})`);
  return data;
}

export const getOrganisationCatalogue = () => call("/catalogue");
export const getNominations = () => call("/nominations");
export const createNomination = (payload) => call("/nominations", { method: "POST", body: payload });
export const updateNomination = (userId, payload) =>
  call(`/nominations/${userId}`, { method: "PATCH", body: payload });
export const setNominationStatus = (userId, status) =>
  call(`/nominations/${userId}/status`, { method: "PATCH", body: { status } });
export const resetNominationPassword = (userId) =>
  call(`/nominations/${userId}/reset-password`, { method: "POST" });
export const deleteNomination = (userId) => call(`/nominations/${userId}`, { method: "DELETE" });
export const getOrganisationJournal = () => call("/journal?limit=100");
