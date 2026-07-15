const BULLETINS_URL = "/data/bulletins-paie.json";
const STORAGE_KEY = "gie_rh_bulletins_created";
const AUTO_DAY_KEY = "gie_rh_bulletins_auto_day";
const AUTO_LAST_KEY = "gie_rh_bulletins_auto_last"; // stores YYYY-MM of last auto gen
const AUTO_ALLOW_PREV_KEY = "gie_rh_bulletins_auto_allow_prev"; // boolean: allow generate for previous month when before day

// Write created bulletins to localStorage
function writeCreated(list) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch (e) {
    // ignore
  }
}

export const MOIS_LABELS = [
  "Janvier",
  "Février",
  "Mars",
  "Avril",
  "Mai",
  "Juin",
  "Juillet",
  "Août",
  "Septembre",
  "Octobre",
  "Novembre",
  "Décembre",
];

function readCreated() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function formatMontantFcfa(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return "—";
  return `${n.toLocaleString("fr-FR")} FCFA`;
}

export function setAutoGenerationDay(day) {
  try {
    if (day == null) return localStorage.removeItem(AUTO_DAY_KEY);
    localStorage.setItem(AUTO_DAY_KEY, String(Number(day)));
  } catch (e) {
    // ignore
  }
}

export function getAutoGenerationDay() {
  try {
    const v = localStorage.getItem(AUTO_DAY_KEY);
    const n = v ? Number(v) : NaN;
    return Number.isFinite(n) && n >= 1 && n <= 31 ? n : null;
  } catch {
    return null;
  }
}

function setLastAutoMonth(yyyyMm) {
  try {
    localStorage.setItem(AUTO_LAST_KEY, yyyyMm);
  } catch {}
}

function getLastAutoMonth() {
  try {
    return localStorage.getItem(AUTO_LAST_KEY) || null;
  } catch {
    return null;
  }
}

export { getLastAutoMonth };

export function setAutoGenerationAllowPrevious(allow) {
  try {
    localStorage.setItem(AUTO_ALLOW_PREV_KEY, allow ? "1" : "0");
  } catch {}
}

export function getAutoGenerationAllowPrevious() {
  try {
    return localStorage.getItem(AUTO_ALLOW_PREV_KEY) === "1";
  } catch {
    return false;
  }
}

/**
 * Vérifie la configuration et génère automatiquement les bulletins si la date configurée est atteinte
 * @param {{retenuesPct?: number, defaultStatut?: string}} options
 */
export async function autoGenerateIfDue(options = {}) {
  const day = getAutoGenerationDay();
  if (!day) return { ran: false, reason: "no-config" };
  const allowPrev = getAutoGenerationAllowPrevious();
  const now = new Date();

  // determine target month/year
  let targetYear = now.getFullYear();
  let targetMonth = now.getMonth() + 1;

  if (now.getDate() < day && allowPrev) {
    const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    targetYear = prev.getFullYear();
    targetMonth = prev.getMonth() + 1;
  }

  const targetYm = `${targetYear}-${String(targetMonth).padStart(2, "0")}`;
  const last = getLastAutoMonth();
  if (last === targetYm) return { ran: false, reason: "already-generated" };

  if (now.getDate() < day && !allowPrev)
    return { ran: false, reason: "not-yet" };

  const res = await generateBulletinsForMonth(targetMonth, targetYear, options);
  setLastAutoMonth(targetYm);
  return { ran: true, result: res, target: targetYm };
}

/**
 * @param {{ mois?: number, annee?: number, departement?: string, statut?: string }} [filters]
 */
export async function getBulletins(filters = {}) {
  const res = await fetch(BULLETINS_URL);
  if (!res.ok) throw new Error("Impossible de charger les bulletins");
  const data = await res.json();
  const base = Array.isArray(data) ? data : [];
  let list = [...base, ...readCreated()];

  if (filters.mois != null && filters.mois !== "") {
    list = list.filter((b) => Number(b.mois) === Number(filters.mois));
  }
  if (filters.annee != null && filters.annee !== "") {
    list = list.filter((b) => Number(b.annee) === Number(filters.annee));
  }
  if (filters.departement) {
    list = list.filter(
      (b) => String(b.departement) === String(filters.departement),
    );
  }
  if (filters.statut) {
    list = list.filter((b) => String(b.statut) === String(filters.statut));
  }

  return list.sort((a, b) => {
    const da = Number(b.annee) * 100 + Number(b.mois);
    const db = Number(a.annee) * 100 + Number(a.mois);
    if (da !== db) return da - db;
    return String(a.fullName).localeCompare(String(b.fullName), "fr");
  });
}

/**
 * @param {string|number} id
 */
export async function getBulletinById(id) {
  const all = await getBulletins();
  return all.find((b) => String(b.id) === String(id)) || null;
}

/**
 * Somme des nets à payer pour une liste de bulletins.
 */
export function computeMasseSalariale(bulletins) {
  return (bulletins || []).reduce(
    (sum, b) => sum + (Number(b.netAPayer) || 0),
    0,
  );
}

/**
 * Ajoute un bulletin créé localement (écrit dans localStorage)
 * @param {object} bulletin
 */
export function appendBulletin(bulletin) {
  const list = readCreated();
  const next = { ...bulletin, id: bulletin.id ?? Date.now() };
  list.push(next);
  writeCreated(list);
  return next;
}

/**
 * Génère les bulletins de paie pour tous les employés actifs pour un mois/année donnés.
 * Utilise `formData.financier.salaireBase` si présent, sinon ignore l'employé.
 * Retourne { generated: Array, skipped: Array }
 */
export async function generateBulletinsForMonth(mois, annee, options = {}) {
  // lazy import to avoid cycles
  const { getEmployes } = await import("./employesService");
  const employes = await getEmployes();
  const periodeLabel = `${MOIS_LABELS[mois - 1] ?? ""} ${annee}`.trim();

  const generated = [];
  const skipped = [];

  for (const emp of employes) {
    if (String(emp.statut).toLowerCase() !== "actif") {
      skipped.push({ employeId: emp.id, reason: "statut not actif" });
      continue;
    }

    const salaireBase = Number(
      emp?.formData?.financier?.salaireBase || emp?.salaireBase || 0,
    );
    if (!salaireBase || !Number.isFinite(salaireBase) || salaireBase <= 0) {
      skipped.push({ employeId: emp.id, reason: "no salaireBase" });
      continue;
    }

    const salaireBrut = Math.round(salaireBase);
    const retenues = Math.round(salaireBrut * (options.retenuesPct ?? 0.1)); // default 10%
    const netAPayer = salaireBrut - retenues;

    const bulletin = {
      id: Date.now() + Math.floor(Math.random() * 1000),
      employeId: emp.id,
      matricule: emp.matricule || "",
      fullName: emp.fullName || "",
      email: emp?.formData?.personnel?.email || "",
      departement:
        emp.departement || emp?.formData?.professionnel?.departement || "",
      poste: emp.poste || emp?.formData?.professionnel?.poste || "",
      mois,
      annee,
      periodeLabel,
      salaireBrut,
      retenues,
      netAPayer,
      statut: options.defaultStatut || "En attente",
      datePaiement: null,
      avatarUrl: emp.avatarUrl || null,
    };

    appendBulletin(bulletin);
    generated.push(bulletin);
  }

  return { generated, skipped };
}
