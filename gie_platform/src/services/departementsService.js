import { API_BASE_URL, USE_MOCK_JSON } from "./dataConfig";
import { getEmployes, updateEmploye } from "./employesService";
import { operationalScopeHeaders } from "./subsidiaryContext";

const DEPARTEMENTS_URL = "/data/departements.json";
const STORAGE_KEY = "gie_rh_departements_created";
const HIDDEN_KEY = "gie_rh_departements_hidden";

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
  if (!USE_MOCK_JSON) {
    const res = await fetch(`${API_BASE_URL}/rh/departements`, {
      headers: authHeaders(),
    });
    const data = await handleResponse(
      res,
      "Impossible de charger les départements",
    );
    return Array.isArray(data) ? data : [];
  }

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
  if (!USE_MOCK_JSON) {
    const res = await fetch(`${API_BASE_URL}/rh/departements/${id}`, {
      headers: authHeaders(),
    });
    const departement = await handleResponse(
      res,
      "Impossible de charger le département",
    );
    const employes = await getEmployes();
    const [enriched] = enrichDepartementsWithEmployes([departement], employes);
    return enriched || null;
  }

  const all = await getDepartements();
  return all.find((d) => String(d.id) === String(id)) || null;
}

/**
 * @param {object} departement
 */
export async function appendDepartement(departement) {
  if (!USE_MOCK_JSON) {
    const res = await fetch(`${API_BASE_URL}/rh/departements`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...authHeaders(),
      },
      body: JSON.stringify(departement),
    });
    return handleResponse(res, "Erreur création département");
  }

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

export async function updateDepartement(id, updated) {
  if (!USE_MOCK_JSON) {
    const res = await fetch(`${API_BASE_URL}/rh/departements/${id}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        ...authHeaders(),
      },
      body: JSON.stringify(updated),
    });
    return handleResponse(res, "Erreur mise à jour département");
  }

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
export async function deleteDepartement(id) {
  if (!USE_MOCK_JSON) {
    const res = await fetch(`${API_BASE_URL}/rh/departements/${id}`, {
      method: "DELETE",
      headers: authHeaders(),
    });
    await handleResponse(res, "Erreur suppression département");
    return true;
  }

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

export function formatNextDepartementCode(existingCount) {
  const next = Math.max(0, Number(existingCount) || 0) + 1;
  return `DEPT-${String(next).padStart(3, "0")}`;
}

/** Prochain code département (même logique que l'API). */
export async function getNextDepartementCode() {
  const list = await getDepartements();
  return formatNextDepartementCode(list.length);
}

/**
 * @param {object} form
 * @param {{ isCreate?: boolean }} [options]
 */
export function departementFromForm(form, { isCreate = false } = {}) {
  const payload = {
    nom: String(form.nom || "").trim(),
    description: String(form.description || "").trim(),
    responsableId: form.responsableId ? Number(form.responsableId) : null,
    responsableName: String(form.responsableName || "").trim(),
    statut: form.statut || "Actif",
    dateCreation: form.dateCreation || new Date().toISOString().slice(0, 10),
    budgetAnnuel: String(form.budgetAnnuel || "").trim(),
  };

  if (!isCreate) {
    payload.code = String(form.code || "").trim();
  }

  return payload;
}

/** Retourne le nom du responsable hiérarchique d'un département (par nom). */
export function getResponsableNameByDepartementNom(nom, departements = []) {
  const target = normalizeDepartmentName(nom);
  if (!target) return "";

  const dept = departements.find(
    (d) => normalizeDepartmentName(d.nom) === target,
  );
  return String(dept?.responsableName || "").trim();
}

export function isEmployeInDepartement(employe, departementNom) {
  const target = normalizeDepartmentName(departementNom);
  if (!target) return false;
  return getEmployeeDepartment(employe) === target;
}

/**
 * Rattache plusieurs employés à un département (mise à jour du champ departement).
 */
export async function associateEmployesToDepartement(
  departement,
  employeIds,
  allEmployes = [],
) {
  const byId = new Map(allEmployes.map((emp) => [String(emp.id), emp]));
  const ids = Array.isArray(employeIds) ? employeIds : [];

  await Promise.all(
    ids.map(async (id) => {
      const emp = byId.get(String(id));
      if (!emp) return;

      const existingSuperieur =
        emp?.formData?.professionnel?.superieur?.trim() || "";

      await updateEmploye(id, {
        departement: departement.nom,
        formData: {
          ...(emp.formData || {}),
          professionnel: {
            ...(emp.formData?.professionnel || {}),
            departement: departement.nom,
            superieur:
              existingSuperieur || departement.responsableName || "",
          },
        },
      });
    }),
  );
}
