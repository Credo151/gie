import { API_BASE_URL } from "./dataConfig";

function authHeaders() {
  return {};
}

async function handleResponse(res) {
  if (!res.ok) {
    const error = await res.json().catch(() => ({ message: "Erreur API" }));
    throw new Error(error.message || "Erreur API");
  }
  return res.json();
}

/** GET /api/employee/me */
export async function getMyProfile() {
  const res = await fetch(`${API_BASE_URL}/employee/me`, {
    headers: authHeaders(),
  });
  return handleResponse(res);
}

/** GET /api/employee/conges */
export async function getMyConges(filters = {}) {
  const params = new URLSearchParams();
  if (filters.statut) params.set("statut", filters.statut);
  const qs = params.toString();
  const res = await fetch(
    `${API_BASE_URL}/employee/conges${qs ? `?${qs}` : ""}`,
    { headers: authHeaders() },
  );
  const data = await handleResponse(res);
  return Array.isArray(data) ? data : [];
}

/** GET /api/employee/conges/:id */
export async function getMyCongeById(id) {
  const res = await fetch(`${API_BASE_URL}/employee/conges/${id}`, {
    headers: authHeaders(),
  });
  if (res.status === 404) return null;
  return handleResponse(res);
}

/** POST /api/employee/conges */
export async function createMyConge(payload) {
  const res = await fetch(`${API_BASE_URL}/employee/conges`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const error = await res.json().catch(() => ({ message: "Erreur création congé" }));
    const err = new Error(error.message || "Erreur création congé");
    if (error.message?.includes("Solde insuffisant")) {
      err.code = "SOLDE_INSUFFISANT";
    }
    throw err;
  }
  return res.json();
}

/** GET /api/notifications — employé ou administration. */
export async function getMyNotifications() {
  const res = await fetch(`${API_BASE_URL}/notifications`, {
    headers: authHeaders(),
  });
  const data = await handleResponse(res);
  return Array.isArray(data) ? data : [];
}

/** PATCH /api/notifications/:id/read */
export async function markMyNotificationRead(id) {
  const res = await fetch(`${API_BASE_URL}/notifications/${id}/read`, {
    method: "PATCH",
    headers: authHeaders(),
  });
  const data = await handleResponse(res);
  return Array.isArray(data) ? data : [];
}

/** PATCH /api/notifications/read-all */
export async function markAllMyNotificationsRead() {
  const res = await fetch(`${API_BASE_URL}/notifications/read-all`, {
    method: "PATCH",
    headers: authHeaders(),
  });
  const data = await handleResponse(res);
  return Array.isArray(data) ? data : [];
}

/** DELETE /api/employee/conges/:id — annuler une demande en attente */
export async function deleteMyConge(id) {
  const res = await fetch(`${API_BASE_URL}/employee/conges/${id}`, {
    method: "DELETE",
    headers: authHeaders(),
  });
  if (!res.ok) {
    const error = await res.json().catch(() => ({ message: "Erreur annulation" }));
    throw new Error(error.message || "Erreur annulation");
  }
  return res.json();
}
