import { getEmployes } from "./employesService";

const DEPARTEMENTS_URL = "/data/departements.json";
const STORAGE_KEY = "gie_rh_departements_created";
const HIDDEN_KEY = "gie_rh_departements_hidden";

function readHidden() {
  try {
    const raw = localStorage.getItem(HIDDEN_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function writeHidden(ids) {
  localStorage.setItem(HIDDEN_KEY, JSON.stringify(ids));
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

function parseSalary(employe) {
  const fin = employe?.formData?.financier;
  const raw = fin?.salaireBase ?? employe?.salaireBase ?? "";
  const n = Number(
    String(raw)
      .replace(/\s/g, "")
      .replace(/[^\d.-]/g, ""),
  );
  return Number.isFinite(n) ? n : 0;
}

function normalizeDepartmentName(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

function getEmployeeDepartment(emp) {
  return (
    normalizeDepartmentName(emp?.departement) ||
    normalizeDepartmentName(emp?.formData?.professionnel?.departement)
  );
}

/**
 * @param {Array} departements
 * @param {Array} employes
 */
export function enrichDepartementsWithEmployes(departements, employes) {
  const list = Array.isArray(employes) ? employes : [];
  return (departements || []).map((d) => {
    const nom = normalizeDepartmentName(d.nom);
    const members = list.filter((e) => getEmployeeDepartment(e) === nom);
    const masseSalariale = members.reduce((sum, e) => sum + parseSalary(e), 0);
    return {
      ...d,
      nbEmployes: members.length,
      masseSalariale,
      employes: members,
    };
  });
}

async function loadRawDepartements() {
  const res = await fetch(DEPARTEMENTS_URL);
  if (!res.ok) throw new Error("Impossible de charger les départements");
  const data = await res.json();
  const base = Array.isArray(data) ? data : [];
  const hidden = new Set(readHidden());
  const merged = [...base, ...readCreated()].filter(
    (d) => !hidden.has(String(d.id)),
  );
  return merged;
}

/**
 * @returns {Promise<Array>}
 */
export async function getDepartements() {
  const [raw, employes] = await Promise.all([
    loadRawDepartements(),
    getEmployes(),
  ]);
  return enrichDepartementsWithEmployes(raw, employes);
}

/**
 * @param {string|number} id
 */
export async function getDepartementById(id) {
  const all = await getDepartements();
  return all.find((d) => String(d.id) === String(id)) || null;
}

/**
 * @param {object} departement
 */
export function appendDepartement(departement) {
  const list = readCreated();
  const nextId = departement.id ?? Date.now();
  const next = {
    ...departement,
    id: nextId,
    code: departement.code || `DEPT-${String(nextId).slice(-3)}`,
  };
  list.push(next);
  writeCreated(list);
  return next;
}

export function updateDepartement(id, updated) {
  const list = readCreated();
  const idStr = String(id);
  const idx = list.findIndex((d) => String(d.id) === idStr);
  if (idx !== -1) {
    const merged = { ...list[idx], ...updated, id: list[idx].id };
    list[idx] = merged;
    writeCreated(list);
    return merged;
  }
  const toAdd = { ...updated, id };
  list.push(toAdd);
  writeCreated(list);
  return toAdd;
}

/**
 * @param {string|number} id
 */
export function deleteDepartement(id) {
  const created = readCreated();
  const inCreated = created.some((d) => String(d.id) === String(id));
  if (inCreated) {
    writeCreated(created.filter((d) => String(d.id) !== String(id)));
    return true;
  }
  const hidden = readHidden();
  if (!hidden.includes(String(id))) {
    writeHidden([...hidden, String(id)]);
    return true;
  }
  return false;
}

export function isDepartementFromStorage(id) {
  return readCreated().some((d) => String(d.id) === String(id));
}

/**
 * @param {object} form
 */
export function departementFromForm(form) {
  return {
    code: String(form.code || "").trim(),
    nom: String(form.nom || "").trim(),
    description: String(form.description || "").trim(),
    responsableId: form.responsableId ? Number(form.responsableId) : null,
    responsableName: String(form.responsableName || "").trim(),
    statut: form.statut || "Actif",
    dateCreation: form.dateCreation || new Date().toISOString().slice(0, 10),
    budgetAnnuel: String(form.budgetAnnuel || "").trim(),
  };
}
