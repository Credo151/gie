import { API_BASE_URL, USE_MOCK_JSON } from "./dataConfig";
import { operationalScopeHeaders } from "./subsidiaryContext";

const PRESENCES_URL = "/data/presences.json";
const STORAGE_KEY = "gie_rh_presences_created";

function authHeaders() {
  return operationalScopeHeaders();
}

async function handleResponse(res, fallbackMessage) {
  if (!res.ok) {
    const error = await res.json().catch(() => ({ message: fallbackMessage }));
    throw new Error(error.message || fallbackMessage);
  }
  return res.json();
}

function readCreated() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeCreated(list) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
}

function sortPresences(list) {
  return [...list].sort((a, b) => {
    const da = new Date(a.date || 0).getTime();
    const db = new Date(b.date || 0).getTime();
    if (db !== da) return db - da;
    return String(a.fullName).localeCompare(String(b.fullName), "fr");
  });
}

export async function getPresences() {
  if (!USE_MOCK_JSON) {
    const res = await fetch(`${API_BASE_URL}/rh/presences`, {
      headers: authHeaders(),
    });
    const data = await handleResponse(
      res,
      "Impossible de charger les présences",
    );
    return sortPresences(Array.isArray(data) ? data : []);
  }

  const res = await fetch(PRESENCES_URL);
  if (!res.ok) throw new Error("Impossible de charger les présences");
  const data = await res.json();
  const base = Array.isArray(data) ? data : [];
  return sortPresences([...base, ...readCreated()]);
}

export async function getPresenceById(id) {
  if (!USE_MOCK_JSON) {
    const res = await fetch(`${API_BASE_URL}/rh/presences/${id}`, {
      headers: authHeaders(),
    });
    if (res.status === 404) return null;
    return handleResponse(res, "Impossible de charger la présence");
  }

  const all = await getPresences();
  return all.find((p) => String(p.id) === String(id)) || null;
}

export async function createPresence(payload) {
  if (!USE_MOCK_JSON) {
    const res = await fetch(`${API_BASE_URL}/rh/presences`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...authHeaders(),
      },
      body: JSON.stringify(payload),
    });
    return handleResponse(res, "Erreur création présence");
  }

  const list = readCreated();
  const next = { ...payload, id: payload.id ?? Date.now() };
  list.push(next);
  writeCreated(list);
  return next;
}

export async function updatePresence(id, updated) {
  if (!USE_MOCK_JSON) {
    const res = await fetch(`${API_BASE_URL}/rh/presences/${id}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        ...authHeaders(),
      },
      body: JSON.stringify(updated),
    });
    return handleResponse(res, "Erreur mise à jour présence");
  }

  const list = readCreated();
  const idStr = String(id);
  const idx = list.findIndex((p) => String(p.id) === idStr);
  if (idx !== -1) {
    const merged = { ...list[idx], ...updated, id: list[idx].id };
    list[idx] = merged;
    writeCreated(list);
    return merged;
  }

  const baseRes = await fetch(PRESENCES_URL);
  const base = baseRes.ok ? await baseRes.json() : [];
  const seedItem = (Array.isArray(base) ? base : []).find(
    (p) => String(p.id) === idStr,
  );
  if (!seedItem) throw new Error("Présence introuvable");

  const merged = { ...seedItem, ...updated, id: seedItem.id };
  list.push(merged);
  writeCreated(list);
  return merged;
}

export async function deletePresence(id) {
  if (!USE_MOCK_JSON) {
    const res = await fetch(`${API_BASE_URL}/rh/presences/${id}`, {
      method: "DELETE",
      headers: authHeaders(),
    });
    await handleResponse(res, "Erreur suppression présence");
    return true;
  }

  const list = readCreated();
  const next = list.filter((p) => String(p.id) !== String(id));
  if (next.length !== list.length) {
    writeCreated(next);
    return true;
  }
  return false;
}

export async function toggleValidationRh(id, currentValue) {
  const next = currentValue === "OUI" ? "NON" : "OUI";
  return updatePresence(id, { validationRh: next });
}
