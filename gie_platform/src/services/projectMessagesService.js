import { API_BASE_URL } from "./dataConfig";
import { operationalScopeHeaders } from "./subsidiaryContext";

async function request(path, { method = "GET", body } = {}) {
  const res = await fetch(`${API_BASE_URL}/projects${path}`, {
    method,
    headers: {
      ...operationalScopeHeaders(),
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

/** Signalé quand des nouveautés projet sont lues : les badges se rafraîchissent. */
export const PROJECT_ACTIVITY_EVENT = "gie-project-activity";

export function announceProjectActivity() {
  window.dispatchEvent(new Event(PROJECT_ACTIVITY_EVENT));
}

/** Nouveautés non lues : { total, byProject: { [projectId]: n } }. */
export const getProjectActivityUnread = () => request("/activity/unread");

export const markProjectActivityRead = async (projectId) => {
  const result = await request(`/${encodeURIComponent(projectId)}/activity/read`, {
    method: "POST",
    body: {},
  });
  announceProjectActivity();
  return result;
};
