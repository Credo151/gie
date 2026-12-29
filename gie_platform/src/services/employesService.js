import { API_BASE_URL, USE_MOCK_JSON } from "./dataConfig";
import { reserveMockMatriculeFromStorage } from "./entrepriseService";
import authService from "./authService";
import { getMyProfile } from "./employeePortalService";
import { getSubsidiaryContext, subsidiaryAwareHeaders } from "./subsidiaryContext";
import { persistEmployeDocuments } from "../utils/employeDisplay";

const EMPLOYES_URL = "/data/employes.json";
const STORAGE_KEY = "gie_rh_employes_created";
const HIDDEN_KEY = "gie_rh_employes_hidden";

function authHeaders(companyId) {
  if (companyId != null && companyId !== "") {
    return { "x-company-id": String(companyId) };
  }
  // Mère sélectionnée sans filiale : les employés de la mère elle-même, pas ceux du siège.
  const ctx = getSubsidiaryContext();
  if (ctx?.level === "mother" && ctx.motherId) {
    return { "x-company-id": String(ctx.motherId) };
  }
  return subsidiaryAwareHeaders();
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

function getEmployeRecencyTimestamp(emp) {
  const createdAt = emp?.createdAt || emp?.created_at;
  if (createdAt) {
    const parsed = Date.parse(createdAt);
    if (!Number.isNaN(parsed)) return parsed;
  }

  const id = Number(emp?.id);
  if (Number.isFinite(id) && id > 1_000_000_000_000) return id;
  return Number.isFinite(id) ? id : 0;
}

export function sortEmployesByRecent(list) {
  return [...list].sort(
    (a, b) => getEmployeRecencyTimestamp(b) - getEmployeRecencyTimestamp(a),
  );
}

/** Mode mock uniquement : en mode API, seule la réponse serveur fait foi. */
function mergeLocalEmployes(base) {
  const hidden = new Set(readHidden());
  const created = readCreated();
  const merged = [...base, ...created].filter(
    (e) => !hidden.has(String(e.id)),
  );
  return sortEmployesByRecent(merged.map(enrichEmploye));
}

/**
 * @param {{ companyId?: string|number }} [options] — force le scope filiale (x-company-id)
 * @returns {Promise<Array>}
 */
export async function getEmployes(options = {}) {
  const companyId = options.companyId;

  if (USE_MOCK_JSON) {
    const res = await fetch(EMPLOYES_URL);
    if (!res.ok) throw new Error("Impossible de charger les employés");
    const data = await res.json();
    const base = Array.isArray(data) ? data : [];
    let list = mergeLocalEmployes(base);
    if (companyId != null && companyId !== "") {
      list = list.filter(
        (e) =>
          e.companyId == null ||
          String(e.companyId) === String(companyId),
      );
    }
    return list;
  }

  const res = await fetch(`${API_BASE_URL}/rh/employes`, {
    headers: authHeaders(companyId),
  });
  if (!res.ok) throw new Error("Impossible de charger les employés");
  const data = await res.json();
  const list = Array.isArray(data) ? data : [];
  return sortEmployesByRecent(list.map(enrichEmploye));
}

/**
 * @param {object} employe
 * @returns {Promise<{ employe: object, account?: object|null }>}
 */
function generateMockTemporaryPassword(length = 12) {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#";
  let password = "";
  const values = crypto.getRandomValues(new Uint32Array(length));
  for (let i = 0; i < length; i += 1) {
    password += chars[values[i] % chars.length];
  }
  return password;
}

function buildMockAccount(employe) {
  const email = employe.formData?.personnel?.email?.trim();
  if (!email) return null;

  const localPart = email.split("@")[0] || "employe";
  const username = localPart.replace(/[^a-z0-9._-]/gi, "").toLowerCase() || "employe";

  return {
    email: email.toLowerCase(),
    username,
    temporaryPassword: generateMockTemporaryPassword(),
    emailSent: false,
    simulated: true,
  };
}

export async function appendEmploye(employe) {
  if (USE_MOCK_JSON) {
    const all = await getEmployes();
    const matricule = reserveMockMatriculeFromStorage(all.map((e) => e.matricule));
    const formData = employe.formData
      ? {
          ...employe.formData,
          professionnel: {
            ...(employe.formData.professionnel || {}),
            matricule,
          },
        }
      : employe.formData;

    const list = readCreated();
    const next = {
      ...employe,
      id: employe.id ?? Date.now(),
      matricule,
      formData,
      createdAt: employe.createdAt ?? new Date().toISOString(),
    };
    list.push(next);
    writeCreated(list);
    const enriched = enrichEmploye(next);
    return { employe: enriched, account: buildMockAccount(next) };
  }

  const res = await fetch(`${API_BASE_URL}/rh/employes`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(),
    },
    body: JSON.stringify(employe),
  });

  if (!res.ok) {
    const error = await res.json().catch(() => ({ message: "Erreur création employé" }));
    throw new Error(error.message || "Erreur création employé");
  }

  const data = await res.json();
  if (data?.employe) {
    return {
      employe: enrichEmploye(data.employe),
      account: data.account ?? null,
      quota: data.quota ?? null,
    };
  }

  return { employe: enrichEmploye(data), account: null, quota: null };
}

/** Quota d'employés facturables du groupe (null en mode mock ou si indisponible). */
export async function getEmployeQuota() {
  if (USE_MOCK_JSON) return null;
  const res = await fetch(`${API_BASE_URL}/rh/employes/quota`, {
    headers: authHeaders(),
  });
  if (!res.ok) return null;
  return res.json();
}

/**
 * Demande à l'équipe GIE d'augmenter le plafond d'employés ou de changer d'offre.
 * @returns {Promise<{ requested: boolean, alreadyRequested?: boolean }>}
 */
export async function requestQuotaUpgrade(message = "") {
  const res = await fetch(`${API_BASE_URL}/rh/employes/quota/upgrade-request`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify({ message }),
  });
  if (!res.ok) {
    const error = await res.json().catch(() => ({ message: "Demande impossible" }));
    throw new Error(error.message || "Demande impossible");
  }
  return res.json();
}

/**
 * Met à jour un employé (mock local ou API).
 * @param {string|number} id
 * @param {object} updated
 * @returns {Promise<object>} l'employé mis à jour
 */
export async function updateEmploye(id, updated) {
  if (USE_MOCK_JSON) {
    const list = readCreated();
    const idStr = String(id);
    const idx = list.findIndex((e) => String(e.id) === idStr);
    if (idx !== -1) {
      const merged = { ...list[idx], ...updated, id: list[idx].id };
      list[idx] = merged;
      writeCreated(list);
      return enrichEmploye(merged);
    }
    const toAdd = { ...updated, id: updated.id ?? id };
    list.push(toAdd);
    writeCreated(list);
    return enrichEmploye(toAdd);
  }

  const res = await fetch(`${API_BASE_URL}/rh/employes/${id}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(),
    },
    body: JSON.stringify(updated),
  });

  if (!res.ok) {
    const error = await res.json().catch(() => ({ message: "Erreur mise à jour employé" }));
    throw new Error(error.message || "Erreur mise à jour employé");
  }

  const data = await res.json();
  return enrichEmploye(data);
}

/**
 * @param {string|number} id
 */
export async function getEmployeById(id) {
  if (USE_MOCK_JSON) {
    const all = await getEmployes();
    const found = all.find((e) => String(e.id) === String(id));
    return found ? enrichEmploye(found) : null;
  }

  if (authService.getUser()?.role === "employee") {
    const profile = await getMyProfile();
    if (!profile || String(profile.id) !== String(id)) {
      return null;
    }
    return enrichEmploye(profile);
  }

  const res = await fetch(`${API_BASE_URL}/rh/employes/${id}`, {
    headers: authHeaders(),
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error("Impossible de charger l'employé");
  const data = await res.json();
  return enrichEmploye(data);
}

/**
 * Supprime un employé (mock local ou API soft delete).
 * @returns {Promise<boolean>} true si supprimé
 */
export async function deleteEmploye(id) {
  if (USE_MOCK_JSON) {
    const list = readCreated();
    const next = list.filter((e) => String(e.id) !== String(id));
    if (next.length === list.length) return false;
    writeCreated(next);
    return true;
  }

  const res = await fetch(`${API_BASE_URL}/rh/employes/${id}`, {
    method: "DELETE",
    headers: authHeaders(),
  });

  if (res.status === 404) return false;
  if (!res.ok) {
    const error = await res.json().catch(() => ({ message: "Erreur suppression employé" }));
    throw new Error(error.message || "Erreur suppression employé");
  }

  return true;
}

/** Complète formData pour les entrées JSON sans wizard. */
export function enrichEmploye(emp) {
  if (!emp) return emp;
  const pro = emp?.professionnel || emp?.formData?.professionnel || {};
  if (emp?.formData) {
    return {
      ...emp,
      departement: emp.departement || pro.departement || "",
    };
  }
  const parts = String(emp.fullName || "")
    .trim()
    .split(/\s+/);
  const prenoms = parts.slice(0, -1).join(" ") || parts[0] || "";
  const nom = parts.length > 1 ? parts[parts.length - 1] : "";
  return {
    ...emp,
    departement: emp.departement || pro.departement || "",
    formData: {
      personnel: {
        nom,
        prenoms,
        situationMatrimoniale: "",
        sexe: "",
        nombreEnfants: "",
        dateNaissance: "",
        phoneCountry: "+229",
        phone: "",
        email: "",
        urgenceNom: "",
        urgencePrenoms: "",
        urgencePhoneCountry: "+229",
        urgencePhone: "",
        urgenceLien: "",
      },
      professionnel: {
        matricule: emp.matricule || "",
        poste: emp.poste || "",
        dateEmbauche: "",
        statutInitial: emp.statut || "Actif",
        departement: emp.departement || "",
        typeContrat: emp.contrat || "",
        superieur: "",
      },
      academique: {
        niveauEtudes: "",
        diplomeObtenu: "",
        dateObtention: "",
        ecoleUniversite: "",
      },
      financier: {
        salaireBase: "",
        elementsRemuneration: [],
        modePaiement: "",
        banque: "",
        numeroCompte: "",
        devise: "FCFA",
      },
      documents: {
        contrat: null,
        identite: null,
        diplomes: null,
        certificatMedical: null,
        commentaireRh: "",
      },
    },
  };
}

async function readJson(res, fallback) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || fallback);
  return data;
}

export async function getEmployePermissions(id) {
  if (USE_MOCK_JSON) {
    throw new Error("Les autorisations employé nécessitent l'API.");
  }
  const res = await fetch(`${API_BASE_URL}/rh/employes/${id}/permissions`, {
    headers: authHeaders(),
  });
  return readJson(res, "Impossible de charger les autorisations");
}

export async function saveEmployePermissions(id, payload) {
  if (USE_MOCK_JSON) {
    throw new Error("Les autorisations employé nécessitent l'API.");
  }
  const res = await fetch(`${API_BASE_URL}/rh/employes/${id}/permissions`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify(payload || {}),
  });
  return readJson(res, "Impossible d'enregistrer les autorisations");
}

export async function getEmployeActivity(id) {
  if (USE_MOCK_JSON) return [];
  const res = await fetch(`${API_BASE_URL}/rh/employes/${id}/activity`, {
    headers: authHeaders(),
  });
  return readJson(res, "Impossible de charger l'activité");
}

export async function employeFromWizardForm(form, { isCreate = false } = {}) {
  const p = form.personnel || {};
  const pro = form.professionnel || {};
  const documents = await persistEmployeDocuments(form.documents || {});
  const fullName =
    [p.prenoms, p.nom].filter(Boolean).join(" ").trim() || "Sans nom";
  return {
    id: Date.now(),
    fullName,
    poste: pro.poste || "—",
    departement: pro.departement || "—",
    contrat: pro.typeContrat || "CDI",
    statut: isCreate ? "Actif" : pro.statutInitial || "Actif",
    avatarUrl: null,
    formData: {
      ...form,
      documents,
    },
  };
}
