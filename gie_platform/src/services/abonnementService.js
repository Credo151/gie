import { API_BASE_URL, USE_MOCK_JSON } from "./dataConfig";
import { operationalScopeHeaders } from "./subsidiaryContext";

const STORAGE_KEY = "gie_abonnements";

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

async function parseError(res, fallback) {
  const error = await res.json().catch(() => ({ message: fallback }));
  throw new Error(error.message || fallback);
}

export async function getAbonnements() {
  if (USE_MOCK_JSON) return readLocal();
  const res = await fetch(`${API_BASE_URL}/factures/abonnements`, { headers: authHeaders() });
  if (!res.ok) throw new Error("Impossible de charger les abonnements");
  const data = await res.json();
  return Array.isArray(data) ? data : [];
}

export async function createAbonnement(payload) {
  if (USE_MOCK_JSON) {
    const next = { ...payload, id: Date.now(), statut: payload.statut || "Actif" };
    const list = readLocal();
    list.unshift(next);
    writeLocal(list);
    return next;
  }
  const res = await fetch(`${API_BASE_URL}/factures/abonnements`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify(payload),
  });
  if (!res.ok) await parseError(res, "Enregistrement impossible");
  return res.json();
}

export async function updateAbonnement(id, payload) {
  if (USE_MOCK_JSON) {
    const list = readLocal();
    const idx = list.findIndex((item) => String(item.id) === String(id));
    const next = { ...(idx >= 0 ? list[idx] : {}), ...payload, id };
    if (idx >= 0) list[idx] = next;
    else list.unshift(next);
    writeLocal(list);
    return next;
  }
  const res = await fetch(`${API_BASE_URL}/factures/abonnements/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify(payload),
  });
  if (!res.ok) await parseError(res, "Mise à jour impossible");
  return res.json();
}

export async function deleteAbonnement(id) {
  if (USE_MOCK_JSON) {
    writeLocal(readLocal().filter((item) => String(item.id) !== String(id)));
    return { id, deleted: true };
  }
  const res = await fetch(`${API_BASE_URL}/factures/abonnements/${id}`, {
    method: "DELETE",
    headers: authHeaders(),
  });
  if (!res.ok) await parseError(res, "Suppression impossible");
  return res.json();
}

export async function emettreAbonnement(id) {
  const res = await fetch(`${API_BASE_URL}/factures/abonnements/${id}/emettre`, {
    method: "POST",
    headers: authHeaders(),
  });
  if (!res.ok) await parseError(res, "Impossible d'émettre la facture d'abonnement");
  return res.json();
}

export async function genererEcheancesAbonnements() {
  const res = await fetch(`${API_BASE_URL}/factures/abonnements/generer-echeances`, {
    method: "POST",
    headers: authHeaders(),
  });
  if (!res.ok) await parseError(res, "Impossible de générer les échéances dues");
  return res.json();
}
