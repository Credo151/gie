import { API_BASE_URL } from "./dataConfig";
import { subsidiaryAwareHeaders } from "./subsidiaryContext";

async function request(path, { method = "GET", body } = {}) {
  const res = await fetch(`${API_BASE_URL}/projects${path}`, {
    method,
    headers: {
      ...subsidiaryAwareHeaders(),
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || "Erreur de messagerie");
  }
  return res.json();
}

/** Fils de discussion : un par projet, avec dernier message et non-lus. */
export const getInboxThreads = () => request("/inbox/threads");

/** Derniers messages du projet, ou seulement ceux postérieurs à `afterId`. */
export const getProjectMessages = (projectId, afterId = 0) =>
  request(`/${encodeURIComponent(projectId)}/messages${afterId ? `?after=${afterId}` : ""}`);

export const sendProjectMessage = (projectId, text) =>
  request(`/${encodeURIComponent(projectId)}/messages`, { method: "POST", body: { text } });

export const markProjectRead = (projectId, upToId) =>
  request(`/${encodeURIComponent(projectId)}/messages/read`, {
    method: "POST",
    body: { upToId },
  });
