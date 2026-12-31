import { API_BASE_URL, USE_MOCK_JSON } from "./dataConfig";
import authService from "./authService";
import { operationalScopeHeaders } from "./subsidiaryContext";
import { DEFAULT_LEAVE_TYPES, normalizeLeaveLabel } from "./congesSolde";

const STORAGE_KEY = "gie_leave_types";
const SETTINGS_URL = `${API_BASE_URL}/settings/entreprise/types-conges`;

export const LEAVE_TYPES_CHANGED_EVENT = "gie:leave-types-changed";

function notifyChanged() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(LEAVE_TYPES_CHANGED_EVENT));
}

async function handle(res, fallback) {
  if (!res.ok) {
    const error = await res.json().catch(() => ({}));
    throw new Error(error.message || fallback);
  }
  return res.json();
}

function readMock() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    if (Array.isArray(parsed) && parsed.length) return parsed;
  } catch {
    /* valeurs par défaut */
  }
  return DEFAULT_LEAVE_TYPES.map((t, i) => ({
    ...t,
    id: i + 1,
    isActive: true,
    sortOrder: i,
    createdAt: null,
  }));
}

function writeMock(list) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  notifyChanged();
}

/** Types actifs proposés dans les formulaires de demande (employé ou RH). */
export async function getActiveLeaveTypes() {
  if (USE_MOCK_JSON) return readMock().filter((t) => t.isActive);
  const isEmployee = authService.getUser()?.role === "employee";
  const url = isEmployee
    ? `${API_BASE_URL}/employee/conges/types`
    : `${API_BASE_URL}/rh/conges/types`;
  const data = await handle(
    await fetch(url, { headers: isEmployee ? {} : operationalScopeHeaders() }),
    "Impossible de charger les types de congés",
  );
  return Array.isArray(data) ? data : [];
}

/** Tous les types (paramètres entreprise). */
export async function getLeaveTypesSettings() {
  if (USE_MOCK_JSON) return readMock();
  const data = await handle(
    await fetch(SETTINGS_URL, { headers: operationalScopeHeaders() }),
    "Impossible de charger les types de congés",
  );
  return Array.isArray(data) ? data : [];
}

function mockSave(id, payload) {
  const list = readMock();
  const label = String(payload.label || "").trim();
  if (
    list.some(
      (t) => normalizeLeaveLabel(t.label) === normalizeLeaveLabel(label) && t.id !== id,
    )
  ) {
    throw new Error(`Le type « ${label} » existe déjà.`);
  }
  const annualDays =
    payload.annualDays === "" || payload.annualDays == null ? null : Number(payload.annualDays);
  const next = {
    label,
    annualDays,
    carryOverMax: annualDays == null ? 0 : Number(payload.carryOverMax) || 0,
    deductibleFromAnnual: annualDays == null && payload.deductibleFromAnnual === true,
    isActive: payload.isActive !== false,
  };
  if (id == null) {
    const created = {
      ...next,
      id: Math.max(0, ...list.map((t) => t.id)) + 1,
      sortOrder: list.length,
      createdAt: new Date().toISOString(),
    };
    writeMock([...list, created]);
    return created;
  }
  const updated = list.map((t) => (t.id === id ? { ...t, ...next } : t));
  writeMock(updated);
  return updated.find((t) => t.id === id);
}

export async function createLeaveType(payload) {
  if (USE_MOCK_JSON) return mockSave(null, payload);
  const created = await handle(
    await fetch(SETTINGS_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...operationalScopeHeaders() },
      body: JSON.stringify(payload),
    }),
    "Impossible de créer le type de congé",
  );
  notifyChanged();
  return created;
}

export async function updateLeaveType(id, payload) {
  if (USE_MOCK_JSON) return mockSave(id, payload);
  const updated = await handle(
    await fetch(`${SETTINGS_URL}/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", ...operationalScopeHeaders() },
      body: JSON.stringify(payload),
    }),
    "Impossible de modifier le type de congé",
  );
  notifyChanged();
  return updated;
}

export async function deleteLeaveType(id) {
  if (USE_MOCK_JSON) {
    writeMock(readMock().filter((t) => t.id !== id));
    return { ok: true, id };
  }
  const result = await handle(
    await fetch(`${SETTINGS_URL}/${id}`, {
      method: "DELETE",
      headers: operationalScopeHeaders(),
    }),
    "Impossible de supprimer le type de congé",
  );
  notifyChanged();
  return result;
}
