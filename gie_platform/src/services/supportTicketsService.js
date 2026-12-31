import { API_BASE_URL, USE_MOCK_JSON } from "./dataConfig";
import { operationalScopeHeaders } from "./subsidiaryContext";

export const TICKETS_UPDATED_EVENT = "gie-crm-tickets-updated";
const LS_KEY = "gie_crm_support_tickets";

function authHeaders() {
  return operationalScopeHeaders();
}

function notifyUpdated() {
  window.dispatchEvent(new Event(TICKETS_UPDATED_EVENT));
}

function readLocal() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocal(list) {
  localStorage.setItem(LS_KEY, JSON.stringify(list));
  notifyUpdated();
}

/**
 * @returns {Promise<object[]>}
 */
export async function listTickets() {
  if (USE_MOCK_JSON) return readLocal();
  const res = await fetch(`${API_BASE_URL}/support-tickets`, {
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error("Erreur API tickets");
  return res.json();
}

/**
 * @param {object} payload
 */
export async function createTicket(payload) {
  if (USE_MOCK_JSON) {
    const list = readLocal();
    const id = list.reduce((m, t) => Math.max(m, Number(t.id) || 0), 0) + 1;
    const ticket = {
      id,
      subject: String(payload.subject || "").trim(),
      description: String(payload.description || "").trim(),
      clientId: payload.clientId ?? null,
      clientName: String(payload.clientName || "").trim(),
      status: payload.status || "Ouvert",
      priority: payload.priority || "Normale",
      assignee: String(payload.assignee || "").trim(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    writeLocal([ticket, ...list]);
    return ticket;
  }
  const res = await fetch(`${API_BASE_URL}/support-tickets`, {
    method: "POST",
    headers: { ...authHeaders(), "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || "Erreur création ticket");
  }
  const ticket = await res.json();
  notifyUpdated();
  return ticket;
}

/**
 * @param {number|string} id
 * @param {object} payload
 */
export async function updateTicket(id, payload) {
  if (USE_MOCK_JSON) {
    const list = readLocal();
    const idx = list.findIndex((t) => String(t.id) === String(id));
    if (idx < 0) throw new Error("Ticket introuvable");
    const next = {
      ...list[idx],
      ...payload,
      id: list[idx].id,
      updatedAt: new Date().toISOString(),
    };
    const copy = [...list];
    copy[idx] = next;
    writeLocal(copy);
    return next;
  }
  const res = await fetch(`${API_BASE_URL}/support-tickets/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { ...authHeaders(), "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || "Erreur mise à jour ticket");
  }
  const ticket = await res.json();
  notifyUpdated();
  return ticket;
}

/**
 * @param {number|string} id
 */
export async function deleteTicket(id) {
  if (USE_MOCK_JSON) {
    writeLocal(readLocal().filter((t) => String(t.id) !== String(id)));
    return { id, deleted: true };
  }
  const res = await fetch(`${API_BASE_URL}/support-tickets/${encodeURIComponent(id)}`, {
    method: "DELETE",
    headers: authHeaders(),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || "Erreur suppression ticket");
  }
  notifyUpdated();
  return res.json();
}
