import { API_BASE_URL, USE_MOCK_JSON } from "./dataConfig";
import authService from "./authService";
import { subsidiaryAwareHeaders } from "./subsidiaryContext";
import { computePayrollFromFiscal } from "./fiscalConfigService";

const BULLETINS_URL = "/data/bulletins-paie.json";
const STORAGE_KEY = "gie_rh_bulletins_created";
const AUTO_DAY_KEY = "gie_rh_bulletins_auto_day";
const AUTO_LAST_KEY = "gie_rh_bulletins_auto_last";
const AUTO_ALLOW_PREV_KEY = "gie_rh_bulletins_auto_allow_prev";

function authHeaders() {
  return subsidiaryAwareHeaders();
}

function isEmployeePortal() {
  return !USE_MOCK_JSON && authService.getUser()?.role === "employee";
}

function writeCreated(list) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {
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

export function formatBulletinMoisLabel(bulletin) {
  const mois = Number(bulletin?.mois);
  const annee = Number(bulletin?.annee);
  if (mois >= 1 && mois <= 12 && annee) {
    return `${MOIS_LABELS[mois - 1]} ${annee}`;
  }
  return bulletin?.periodeLabel || "—";
}

export function getPeriodeForMonth(mois, annee) {
  const m = Number(mois);
  const y = Number(annee);
  if (!m || !y) return { debut: "01", fin: "31", label: "—" };
  const lastDay = new Date(y, m, 0).getDate();
  const pad = (n) => String(n).padStart(2, "0");
  const debut = pad(1);
  const fin = pad(lastDay);
  return { debut, fin, label: `${debut} au ${fin}` };
}

export function getDateDisponibiliteForPeriod(mois, annee) {
  const m = Number(mois);
  const y = Number(annee);
  if (!m || !y) return null;
  let nextM = m + 1;
  let nextY = y;
  if (nextM > 12) {
    nextM = 1;
    nextY += 1;
  }
  return `${nextY}-${String(nextM).padStart(2, "0")}-01`;
}

export const BULLETIN_STATUTS_EMPLOYE = ["Validé", "Payé"];

export function isBulletinVisibleToEmployee(bulletin) {
  if (!bulletin) return false;
  return BULLETIN_STATUTS_EMPLOYE.includes(String(bulletin.statut || ""));
}

/** Visible employé = validé/payé (plus de publication auto à la date). */
export function isBulletinDisponible(bulletin) {
  return isBulletinVisibleToEmployee(bulletin);
}

function enrichBulletin(raw) {
  const mois = Number(raw.mois);
  const annee = Number(raw.annee);
  const periode = getPeriodeForMonth(mois, annee);
  const dateDisponibilite =
    raw.dateDisponibilite || getDateDisponibiliteForPeriod(mois, annee);
  const periodeLabel =
    raw.periodeLabel ||
    (mois >= 1 && mois <= 12 && annee
      ? `${MOIS_LABELS[mois - 1]} ${annee}`
      : "—");

  return {
    ...raw,
    mois,
    annee,
    periodeLabel,
    periodeDebut: raw.periodeDebut || periode.debut,
    periodeFin: raw.periodeFin || periode.fin,
    periodeRange: raw.periodeRange || periode.label,
    dateDisponibilite,
  };
}

export function ensurePaieAutoConfig() {
  if (USE_MOCK_JSON && getAutoGenerationDay() == null) {
    setAutoGenerationDay(1);
  }
}

export function formatBulletinPeriodeRange(bulletin) {
  if (bulletin?.periodeRange) return bulletin.periodeRange;
  const mois = Number(bulletin?.mois);
  const annee = Number(bulletin?.annee);
  if (!mois || !annee) return "—";
  return getPeriodeForMonth(mois, annee).label;
}

export function setAutoGenerationDay(day) {
  if (USE_MOCK_JSON) {
    try {
      if (day == null) return localStorage.removeItem(AUTO_DAY_KEY);
      localStorage.setItem(AUTO_DAY_KEY, String(Number(day)));
    } catch {
      // ignore
    }
  }
}

export function getAutoGenerationDay() {
  if (!USE_MOCK_JSON) return 1;
  try {
    const v = localStorage.getItem(AUTO_DAY_KEY);
    const n = v ? Number(v) : NaN;
    return Number.isFinite(n) && n >= 1 && n <= 31 ? n : null;
  } catch {
    return null;
  }
}

function setLastAutoMonth(yyyyMm) {
  if (!USE_MOCK_JSON) return;
  try {
    localStorage.setItem(AUTO_LAST_KEY, yyyyMm);
  } catch {
    // ignore
  }
}

function getLastAutoMonth() {
  if (!USE_MOCK_JSON) return null;
  try {
    return localStorage.getItem(AUTO_LAST_KEY) || null;
  } catch {
    return null;
  }
}

export { getLastAutoMonth };

export function setAutoGenerationAllowPrevious(allow) {
  if (!USE_MOCK_JSON) return;
  try {
    localStorage.setItem(AUTO_ALLOW_PREV_KEY, allow ? "1" : "0");
  } catch {
    // ignore
  }
}

export function getAutoGenerationAllowPrevious() {
  if (!USE_MOCK_JSON) return false;
  try {
    return localStorage.getItem(AUTO_ALLOW_PREV_KEY) === "1";
  } catch {
    return false;
  }
}

async function handleResponse(res, fallbackMessage) {
  if (!res.ok) {
    const error = await res.json().catch(() => ({ message: fallbackMessage }));
    throw new Error(error.message || fallbackMessage);
  }
  return res.json();
}

function buildFiltersQuery(filters = {}) {
  const qs = new URLSearchParams();
  if (filters.mois != null && filters.mois !== "") {
    qs.set("mois", String(filters.mois));
  }
  if (filters.annee != null && filters.annee !== "") {
    qs.set("annee", String(filters.annee));
  }
  if (filters.employeId != null && filters.employeId !== "") {
    qs.set("employeId", String(filters.employeId));
  }
  if (filters.departement) qs.set("departement", filters.departement);
  if (filters.statut) qs.set("statut", filters.statut);
  return qs.toString();
}

async function getBulletinsMock(filters = {}) {
  const res = await fetch(BULLETINS_URL);
  if (!res.ok) throw new Error("Impossible de charger les bulletins");
  const data = await res.json();
  const base = Array.isArray(data) ? data : [];
  let list = [...base, ...readCreated()];

  if (filters.employeId != null && filters.employeId !== "") {
    list = list.filter(
      (b) => String(b.employeId) === String(filters.employeId),
    );
  }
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

  list = list.map(enrichBulletin);

  if (filters.disponibleOnly) {
    list = list.filter((b) => isBulletinDisponible(b));
  }

  return list.sort((a, b) => {
    const periodA = Number(a.annee) * 100 + Number(a.mois);
    const periodB = Number(b.annee) * 100 + Number(b.mois);
    if (periodB !== periodA) return periodB - periodA;
    return String(a.fullName).localeCompare(String(b.fullName), "fr");
  });
}

/**
 * @param {{ mois?: number, annee?: number, departement?: string, statut?: string, employeId?: number|string, disponibleOnly?: boolean }} [filters]
 */
export async function getBulletins(filters = {}) {
  if (USE_MOCK_JSON) {
    return getBulletinsMock(filters);
  }

  if (isEmployeePortal()) {
    const qs = filters.disponibleOnly ? "?disponibleOnly=1" : "";
    const res = await fetch(`${API_BASE_URL}/employee/bulletins${qs}`, {
      headers: authHeaders(),
    });
    const data = await handleResponse(res, "Impossible de charger les bulletins");
    return (Array.isArray(data) ? data : []).map(enrichBulletin);
  }

  const query = buildFiltersQuery(filters);
  const url = `${API_BASE_URL}/rh/paie${query ? `?${query}` : ""}`;
  const res = await fetch(url, { headers: authHeaders() });
  const data = await handleResponse(res, "Impossible de charger les bulletins");
  let list = (Array.isArray(data) ? data : []).map(enrichBulletin);

  if (filters.disponibleOnly) {
    list = list.filter((b) => isBulletinDisponible(b));
  }

  return list;
}

export async function getBulletinsForEmploye(employeId, options = {}) {
  return getBulletins({ employeId, ...options });
}

export async function getBulletinById(id) {
  if (USE_MOCK_JSON) {
    const all = await getBulletinsMock();
    return all.find((b) => String(b.id) === String(id)) || null;
  }

  const res = await fetch(`${API_BASE_URL}/rh/paie/${id}`, {
    headers: authHeaders(),
  });
  if (res.status === 404) return null;
  const data = await handleResponse(res, "Impossible de charger le bulletin");
  return enrichBulletin(data);
}

export function computeMasseSalariale(bulletins) {
  return (bulletins || []).reduce(
    (sum, b) => sum + (Number(b.netAPayer) || 0),
    0,
  );
}

export function appendBulletin(bulletin) {
  const list = readCreated();
  const next = { ...bulletin, id: bulletin.id ?? Date.now() };
  list.push(next);
  writeCreated(list);
  return next;
}

export async function autoGenerateIfDue(options = {}) {
  if (USE_MOCK_JSON) {
    ensurePaieAutoConfig();
    const configuredDay = getAutoGenerationDay() ?? 1;
    const now = new Date();

    if (now.getDate() < configuredDay) {
      return { ran: false, reason: "not-yet" };
    }

    const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const targetYear = prev.getFullYear();
    const targetMonth = prev.getMonth() + 1;
    const targetYm = `${targetYear}-${String(targetMonth).padStart(2, "0")}`;

    if (getLastAutoMonth() === targetYm) {
      return { ran: false, reason: "already-generated" };
    }

    const dateDisponibilite = getDateDisponibiliteForPeriod(
      targetMonth,
      targetYear,
    );

    const result = await generateBulletinsForMonth(targetMonth, targetYear, {
      defaultStatut: "En attente",
      datePaiement: dateDisponibilite,
      ...options,
    });
    setLastAutoMonth(targetYm);
    return { ran: true, result, target: targetYm };
  }

  if (!authService.isAuthenticated() || isEmployeePortal()) {
    return { ran: false, reason: "skipped" };
  }

  const res = await fetch(`${API_BASE_URL}/rh/paie/auto-generate`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify(options),
  });

  return handleResponse(res, "Génération automatique impossible");
}

export async function generateBulletinsForMonth(mois, annee, options = {}) {
  if (USE_MOCK_JSON) {
    const { getEmployes } = await import("./employesService");
    const employes = await getEmployes();
    const periode = getPeriodeForMonth(mois, annee);
    const periodeLabel = `${MOIS_LABELS[mois - 1] ?? ""} ${annee}`.trim();
    const dateDisponibilite =
      options.datePaiement || getDateDisponibiliteForPeriod(mois, annee);

    const existing = await getBulletinsMock({ mois, annee });
    const existingKeys = new Set(
      existing.map((b) => `${b.employeId}-${b.mois}-${b.annee}`),
    );

    const generated = [];
    const skipped = [];

    for (const emp of employes) {
      const key = `${emp.id}-${mois}-${annee}`;
      if (existingKeys.has(key)) {
        skipped.push({ employeId: emp.id, reason: "already-exists" });
        continue;
      }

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

      const elements = emp?.formData?.financier?.elementsRemuneration;
      const payroll = computePayrollFromFiscal({
        salaireBase,
        elements: Array.isArray(elements) ? elements : [],
      });

      const bulletin = enrichBulletin({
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
        periodeDebut: periode.debut,
        periodeFin: periode.fin,
        periodeRange: periode.label,
        dateDisponibilite,
        salaireBrut: payroll.salaireBrut,
        retenues: payroll.retenues,
        netAPayer: payroll.netAPayer,
        chargesPatronales: payroll.chargesPatronales,
        coutSalarialTotal: payroll.coutSalarialTotal,
        fiscalSnapshot: payroll.fiscalSnapshot,
        statut: options.defaultStatut || "En attente",
        datePaiement: dateDisponibilite,
        avatarUrl: emp.avatarUrl || null,
      });

      appendBulletin(bulletin);
      generated.push(bulletin);
    }

    return { generated, skipped };
  }

  const res = await fetch(`${API_BASE_URL}/rh/paie/generate`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify({ mois, annee, ...options }),
  });

  const data = await handleResponse(res, "Impossible de générer les bulletins");
  return {
    generated: (data.generated || []).map(enrichBulletin),
    skipped: data.skipped || [],
  };
}

export async function updateBulletinStatut(id, statut) {
  if (USE_MOCK_JSON) {
    const list = readCreated();
    const idx = list.findIndex((b) => String(b.id) === String(id));
    if (idx === -1) return null;
    list[idx] = { ...list[idx], statut };
    writeCreated(list);
    return enrichBulletin(list[idx]);
  }

  const res = await fetch(`${API_BASE_URL}/rh/paie/${id}/statut`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify({ statut }),
  });

  const data = await handleResponse(res, "Impossible de mettre à jour le bulletin");
  return enrichBulletin(data);
}

export async function recalculateBulletins({ mois = null, annee = null, employeId = null } = {}) {
  if (USE_MOCK_JSON) {
    return { updatedCount: 0 };
  }

  const res = await fetch(`${API_BASE_URL}/rh/paie/recalculate`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify({ mois, annee, employeId }),
  });

  return handleResponse(res, "Impossible de recalculer les bulletins");
}
