const EMPLOYES_URL = "/data/employes.json";
const STORAGE_KEY = "gie_rh_employes_created";
const HIDDEN_KEY = "gie_rh_employes_hidden";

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

/**
 * @returns {Promise<Array>}
 */
export async function getEmployes() {
  const res = await fetch(EMPLOYES_URL);
  if (!res.ok) throw new Error("Impossible de charger les employés");
  const data = await res.json();
  const base = Array.isArray(data) ? data : [];
  return [...base, ...readCreated()];
}

/**
 * @param {object} employe
 * @returns {object}
 */
export function appendEmploye(employe) {
  const list = readCreated();
  const next = { ...employe, id: employe.id ?? Date.now() };
  list.push(next);
  writeCreated(list);
  return next;
}

/**
 * Met à jour un employé (crée/écrase l'entrée dans le storage local).
 * @param {string|number} id
 * @param {object} updated
 * @returns {object} l'employé mis à jour
 */
export function updateEmploye(id, updated) {
  const list = readCreated();
  const idStr = String(id);
  const idx = list.findIndex((e) => String(e.id) === idStr);
  if (idx !== -1) {
    const merged = { ...list[idx], ...updated, id: list[idx].id };
    list[idx] = merged;
    writeCreated(list);
    return merged;
  }
  // Si l'employé n'était pas dans le storage créé (fichier JSON), on ajoute une entrée
  const toAdd = { ...updated, id: updated.id ?? id };
  list.push(toAdd);
  writeCreated(list);
  return toAdd;
}

/**
 * @param {object} form — données complètes du wizard
 */
/**
 * @param {string|number} id
 */
export async function getEmployeById(id) {
  const all = await getEmployes();
  const found = all.find((e) => String(e.id) === String(id));
  return found ? enrichEmploye(found) : null;
}

/**
 * Supprime un employé créé localement (storage).
 * @returns {boolean} true si supprimé
 */
export function deleteEmploye(id) {
  const list = readCreated();
  const next = list.filter((e) => String(e.id) !== String(id));
  if (next.length === list.length) return false;
  writeCreated(next);
  return true;
}

export function isEmployeFromStorage(id) {
  return readCreated().some((e) => String(e.id) === String(id));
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
      financier: {
        salaireBase: "",
        primes: "",
        retenues: "",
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

export function employeFromWizardForm(form) {
  const p = form.personnel || {};
  const pro = form.professionnel || {};
  const fullName =
    [p.prenoms, p.nom].filter(Boolean).join(" ").trim() || "Sans nom";
  return {
    id: Date.now(),
    matricule: pro.matricule || `EMP-${String(Date.now()).slice(-6)}`,
    fullName,
    poste: pro.poste || "—",
    departement: pro.departement || "—",
    contrat: pro.typeContrat || "CDI",
    statut: pro.statutInitial || "Actif",
    avatarUrl: null,
    formData: form,
  };
}
