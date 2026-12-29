import { API_BASE_URL } from "./dataConfig";
import { announceProjectActivity } from "./projectMessagesService";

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

/** GET /api/employee/assignments */
export async function getMyAssignments() {
  const res = await fetch(`${API_BASE_URL}/employee/assignments`, {
    headers: authHeaders(),
  });
  const data = await handleResponse(res);
  return Array.isArray(data) ? data : [];
}

/** PATCH /api/employee/assignments/:id */
export async function updateMyAssignmentStatus(id, status) {
  const res = await fetch(`${API_BASE_URL}/employee/assignments/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify({ status }),
  });
  return handleResponse(res);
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

async function projetsRequest(path = "", { method = "GET", body } = {}) {
  const res = await fetch(`${API_BASE_URL}/employee/projets${path}`, {
    method,
    headers: body ? { "Content-Type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  return handleResponse(res);
}

/** GET /api/employee/projets — projets dont je suis membre. */
export async function getMyProjects() {
  const data = await projetsRequest();
  return Array.isArray(data) ? data : [];
}

/** GET /api/employee/projets/:id */
export const getMyProject = (id) => projetsRequest(`/${encodeURIComponent(id)}`);

/** PATCH /api/employee/projets/:id/tasks/:taskId — { columnKey } ou { checklistIndex, done } */
export const updateMyProjectTask = (projectId, taskId, patch) =>
  projetsRequest(`/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}`, {
    method: "PATCH",
    body: patch,
  });

export const getMyProjectsActivity = () => projetsRequest("/activity/unread");

export const markMyProjectActivityRead = async (projectId) => {
  const result = await projetsRequest(`/${encodeURIComponent(projectId)}/activity/read`, {
    method: "POST",
    body: {},
  });
  announceProjectActivity();
  return result;
};

/** Messagerie de mes projets, même forme que l'API administration. */
export const myProjectChatApi = {
  getThreads: () => projetsRequest("/inbox/threads"),
  getMessages: (projectId, afterId = 0) =>
    projetsRequest(`/${encodeURIComponent(projectId)}/messages${afterId ? `?after=${afterId}` : ""}`),
  send: (projectId, text) =>
    projetsRequest(`/${encodeURIComponent(projectId)}/messages`, { method: "POST", body: { text } }),
  markRead: (projectId, upToId) =>
    projetsRequest(`/${encodeURIComponent(projectId)}/messages/read`, {
      method: "POST",
      body: { upToId },
    }),
};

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
