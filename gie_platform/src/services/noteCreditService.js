import { API_BASE_URL, USE_MOCK_JSON } from "./dataConfig";
import { operationalScopeHeaders } from "./subsidiaryContext";

const STORAGE_KEY = "gie_notes_credit";

function authHeaders() {
  return operationalScopeHeaders();
}

function readLocal() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocal(list) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
}

export async function getNotesCredit() {
  if (USE_MOCK_JSON) return readLocal();
  const res = await fetch(`${API_BASE_URL}/factures/notes-credit`, { headers: authHeaders() });
  if (!res.ok) throw new Error("Impossible de charger les notes de crédit");
  const data = await res.json();
  return Array.isArray(data) ? data : [];
}

export async function getNoteCredit(id) {
  if (USE_MOCK_JSON) {
    return readLocal().find((note) => String(note.id) === String(id)) || null;
  }
  const res = await fetch(`${API_BASE_URL}/factures/notes-credit/${id}`, {
    headers: authHeaders(),
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error("Note de crédit introuvable");
  return res.json();
}

export async function getProchainNumeroNote() {
  if (USE_MOCK_JSON) {
    const year = new Date().getFullYear();
    return `NC-${year}-${String(readLocal().length + 1).padStart(4, "0")}`;
  }
  const res = await fetch(`${API_BASE_URL}/factures/notes-credit/suivant`, {
    headers: authHeaders(),
  });
  if (!res.ok) return "";
  const data = await res.json();
  return data.numero || "";
}

export async function createNoteCredit(payload) {
  if (USE_MOCK_JSON) {
    const list = readLocal();
    const next = { ...payload, id: Date.now(), numero: payload.numero || `NC-${Date.now()}`, statut: "Émise" };
    list.unshift(next);
    writeLocal(list);
    return next;
  }
  const res = await fetch(`${API_BASE_URL}/factures/notes-credit`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const error = await res.json().catch(() => ({ message: "Enregistrement impossible" }));
    throw new Error(error.message || "Enregistrement impossible");
  }
  return res.json();
}

export async function updateNoteCredit(id, payload) {
  if (USE_MOCK_JSON) {
    const list = readLocal();
    const idx = list.findIndex((note) => String(note.id) === String(id));
    const next = { ...(idx >= 0 ? list[idx] : {}), ...payload, id };
    if (idx >= 0) list[idx] = next;
    else list.unshift(next);
    writeLocal(list);
    return next;
  }
  const res = await fetch(`${API_BASE_URL}/factures/notes-credit/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const error = await res.json().catch(() => ({ message: "Mise à jour impossible" }));
    throw new Error(error.message || "Mise à jour impossible");
  }
  return res.json();
}

export async function deleteNoteCredit(id) {
  if (USE_MOCK_JSON) {
    writeLocal(readLocal().filter((note) => String(note.id) !== String(id)));
    return { id, deleted: true };
  }
  const res = await fetch(`${API_BASE_URL}/factures/notes-credit/${id}`, {
    method: "DELETE",
    headers: authHeaders(),
  });
  if (!res.ok) {
    const error = await res.json().catch(() => ({ message: "Suppression impossible" }));
    throw new Error(error.message || "Suppression impossible");
  }
  return res.json();
}
