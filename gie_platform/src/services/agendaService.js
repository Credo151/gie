import { API_BASE_URL, USE_MOCK_JSON } from "./dataConfig";
import { operationalScopeHeaders } from "./subsidiaryContext";

function authHeaders() {
  return {
    ...operationalScopeHeaders(),
    "Content-Type": "application/json",
  };
}

async function handleResponse(res, fallbackMessage) {
  if (!res.ok) {
    const error = await res.json().catch(() => ({ message: fallbackMessage }));
    throw new Error(error.message || fallbackMessage);
  }
  if (res.status === 204) return null;
  return res.json();
}

export async function listAgendaPeople() {
  if (USE_MOCK_JSON) return [];
  const res = await fetch(`${API_BASE_URL}/agenda/personnes`, { headers: authHeaders() });
  return handleResponse(res, "Impossible de charger les participants");
}

export async function getAgendaEvents() {
  if (USE_MOCK_JSON) {
    const res = await fetch("/data/agenda-events.json");
    if (!res.ok) throw new Error("Impossible de charger les événements de l'agenda.");
    return res.json();
  }
  const res = await fetch(`${API_BASE_URL}/agenda`, { headers: authHeaders() });
  return handleResponse(res, "Impossible de charger les rendez-vous");
}

export async function createAgendaEvent(payload) {
  if (USE_MOCK_JSON) throw new Error("L'enregistrement n'est pas disponible hors ligne");
  const res = await fetch(`${API_BASE_URL}/agenda`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify(payload),
  });
  return handleResponse(res, "Impossible d'enregistrer le rendez-vous");
}

export async function updateAgendaEvent(id, payload) {
  if (USE_MOCK_JSON) throw new Error("L'enregistrement n'est pas disponible hors ligne");
  const res = await fetch(`${API_BASE_URL}/agenda/${id}`, {
    method: "PATCH",
    headers: authHeaders(),
    body: JSON.stringify(payload),
  });
  return handleResponse(res, "Impossible de modifier le rendez-vous");
}

export async function deleteAgendaEvent(id) {
  if (USE_MOCK_JSON) throw new Error("La suppression n'est pas disponible hors ligne");
  const res = await fetch(`${API_BASE_URL}/agenda/${id}`, {
    method: "DELETE",
    headers: authHeaders(),
  });
  return handleResponse(res, "Impossible de supprimer le rendez-vous");
}
