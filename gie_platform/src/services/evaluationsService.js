import { API_BASE_URL, USE_MOCK_JSON } from "./dataConfig";
import { operationalScopeHeaders } from "./subsidiaryContext";

const DATA_URL = "/data/evaluations.json";
const STORAGE_KEY = "gie_rh_evaluations_created";

export const STATUTS_EVALUATION = [
  "Terminé",
  "En attente",
  "En cours",
  "À faire",
];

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

export function evaluationFromForm(form) {
  return {
    employeId: form.employeId ? Number(form.employeId) : null,
    employe: String(form.employe || "").trim(),
    departement: String(form.departement || "").trim(),
    campagne: String(form.campagne || "T2-2025").trim(),
    scoreGlobal: String(form.scoreGlobal || "").trim(),
    manager: String(form.manager || "").trim(),
    dateEvaluation: String(form.dateEvaluation || "").trim(),
    statut: form.statut || "En attente",
    commentaires: String(form.commentaires || "").trim(),
  };
}

export async function getEvaluations() {
  if (!USE_MOCK_JSON) {
    const res = await fetch(`${API_BASE_URL}/rh/evaluations`, {
      headers: authHeaders(),
    });
    const data = await handleResponse(
      res,
      "Impossible de charger les évaluations",
    );
    return Array.isArray(data) ? data : [];
  }

  const response = await fetch(DATA_URL);
  if (!response.ok) {
    throw new Error("Impossible de charger les évaluations");
  }
  const data = await response.json();
  const base = Array.isArray(data) ? data : [];
  return [...base, ...readCreated()].sort(
    (a, b) => Number(b.id) - Number(a.id),
  );
}

export async function getEvaluationById(id) {
  if (!USE_MOCK_JSON) {
    const res = await fetch(`${API_BASE_URL}/rh/evaluations/${id}`, {
      headers: authHeaders(),
    });
    if (res.status === 404) return null;
    return handleResponse(res, "Impossible de charger l'évaluation");
  }

  const all = await getEvaluations();
  return all.find((e) => String(e.id) === String(id)) || null;
}

export async function appendEvaluation(payload) {
  if (!USE_MOCK_JSON) {
    const res = await fetch(`${API_BASE_URL}/rh/evaluations`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...authHeaders(),
      },
      body: JSON.stringify(payload),
    });
    return handleResponse(res, "Erreur création évaluation");
  }

  const list = readCreated();
  const next = { ...payload, id: payload.id ?? Date.now() };
  list.push(next);
  writeCreated(list);
  return next;
}

export async function updateEvaluation(evaluationId, data) {
  if (!USE_MOCK_JSON) {
    const res = await fetch(`${API_BASE_URL}/rh/evaluations/${evaluationId}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        ...authHeaders(),
      },
      body: JSON.stringify(data),
    });
    return handleResponse(res, "Erreur mise à jour évaluation");
  }

  const list = readCreated();
  const idStr = String(evaluationId);
  const idx = list.findIndex((e) => String(e.id) === idStr);
  if (idx !== -1) {
    const merged = { ...list[idx], ...data, id: list[idx].id };
    list[idx] = merged;
    writeCreated(list);
    return merged;
  }

  const baseRes = await fetch(DATA_URL);
  const base = baseRes.ok ? await baseRes.json() : [];
  const seedItem = (Array.isArray(base) ? base : []).find(
    (e) => String(e.id) === idStr,
  );
  if (!seedItem) throw new Error("Évaluation introuvable");

  const merged = { ...seedItem, ...data, id: seedItem.id };
  list.push(merged);
  writeCreated(list);
  return merged;
}

export async function deleteEvaluation(evaluationId) {
  if (!USE_MOCK_JSON) {
    const res = await fetch(`${API_BASE_URL}/rh/evaluations/${evaluationId}`, {
      method: "DELETE",
      headers: authHeaders(),
    });
    await handleResponse(res, "Erreur suppression évaluation");
    return true;
  }

  const list = readCreated();
  const next = list.filter((e) => String(e.id) !== String(evaluationId));
  if (next.length !== list.length) {
    writeCreated(next);
    return true;
  }
  return false;
}
