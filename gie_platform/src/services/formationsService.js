import { USE_MOCK_JSON } from "./dataConfig";

const DATA_URL = "/data/formations.json";
const STORAGE_KEY = "gie_rh_formations_created";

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

function sortFormations(list) {
  return [...list].sort((a, b) => Number(b.id) - Number(a.id));
}

/**
 * Formations RH — pas d'endpoint API pour l'instant.
 * En mode API : liste vide (données par entreprise via backend à venir).
 */
export async function getFormations() {
  if (!USE_MOCK_JSON) {
    return [];
  }

  const response = await fetch(DATA_URL);
  if (!response.ok) {
    throw new Error("Impossible de charger les formations");
  }
  const data = await response.json();
  const base = Array.isArray(data) ? data : [];
  return sortFormations([...base, ...readCreated()]);
}

export async function getFormationById(id) {
  const all = await getFormations();
  return all.find((f) => String(f.id) === String(id)) || null;
}

export async function createFormation(payload) {
  if (!USE_MOCK_JSON) {
    throw new Error(
      "La création de formations via l'API n'est pas encore disponible.",
    );
  }

  const list = readCreated();
  const nextId =
    Math.max(
      0,
      ...list.map((f) => Number(f.id) || 0),
      ...(await getFormations()).map((f) => Number(f.id) || 0),
    ) + 1;

  const created = { ...payload, id: nextId };
  list.push(created);
  writeCreated(list);
  return created;
}

export async function deleteFormation(formationId) {
  if (!USE_MOCK_JSON) {
    return true;
  }

  const list = readCreated();
  const next = list.filter((f) => String(f.id) !== String(formationId));
  if (next.length !== list.length) {
    writeCreated(next);
    return true;
  }
  return false;
}

export async function updateFormation(formationId, data) {
  if (!USE_MOCK_JSON) {
    throw new Error(
      "La modification de formations via l'API n'est pas encore disponible.",
    );
  }

  const list = readCreated();
  const idx = list.findIndex((f) => String(f.id) === String(formationId));
  if (idx >= 0) {
    list[idx] = { ...list[idx], ...data, id: list[idx].id };
    writeCreated(list);
    return list[idx];
  }

  return { ...data, id: formationId };
}
