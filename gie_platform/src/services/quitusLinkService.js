/**
 * Lien Entreprise GIE ↔ Société Quitus.
 *
 * - Persistance API : GET/PUT/DELETE /settings/entreprise/quitus
 * - Cache localStorage pour l’UI (topbar, pages compta)
 */

import authService from "./authService";
import { API_BASE_URL, USE_MOCK_JSON } from "./dataConfig";
import {
  SOCIETES_QUITUS_MOCK,
  enrichirLienQuitus,
  normaliserSocieteQuitus,
} from "./quitusCatalogueMock";
import { listQuitusSocietes } from "./quitusService";

/** Map companyId GIE → lien Quitus. */
const STORAGE_LINKS = "gie_quitus_company_links";

/** Compat pages compta existantes (sélection globale navigateur). */
const STORAGE_COMPAT_SOCIETE = "gie_quitus_societe_id";

/** Événement same-tab quand le lien Quitus change (topbar, etc.). */
export const QUITUS_LIEN_EVENT = "gie:quitus-lien-changed";

function notifierLienQuitus() {
  try {
    window.dispatchEvent(new CustomEvent(QUITUS_LIEN_EVENT));
  } catch {
    /* ignore */
  }
}

/**
 * @typedef {import('./quitusCatalogueMock').SocieteQuitusVue} SocieteQuitusVue
 *
 * @typedef {object} LienQuitus
 * @property {string} companyId
 * @property {string} societeId
 * @property {string} legalName
 * @property {string} currencyCode
 * @property {string} countryCode
 * @property {string} groupeId
 * @property {string} groupeLibelle
 * @property {string} filialeCode
 * @property {string} filialeNom
 * @property {string} linkedAt
 */

function lireLiens() {
  try {
    const brut = localStorage.getItem(STORAGE_LINKS);
    if (!brut) return {};
    const lu = JSON.parse(brut);
    if (!lu || typeof lu !== "object" || Array.isArray(lu)) return {};
    return lu;
  } catch {
    return {};
  }
}

function ecrireLiens(liens) {
  localStorage.setItem(STORAGE_LINKS, JSON.stringify(liens));
}

function persistLocal(lien) {
  const companyId = String(lien.companyId || getGieCompanyId());
  if (!companyId || !lien?.societeId) return;
  const liens = lireLiens();
  liens[companyId] = { ...lien, companyId };
  ecrireLiens(liens);
  localStorage.setItem(STORAGE_COMPAT_SOCIETE, String(lien.societeId));
  notifierLienQuitus();
}

function clearLocal(companyId) {
  if (!companyId) return;
  const liens = lireLiens();
  const societeId = liens[companyId]?.societeId;
  delete liens[companyId];
  ecrireLiens(liens);
  if (societeId && localStorage.getItem(STORAGE_COMPAT_SOCIETE) === String(societeId)) {
    localStorage.removeItem(STORAGE_COMPAT_SOCIETE);
  }
  notifierLienQuitus();
}

async function apiQuitusLink(method, body) {
  const res = await fetch(`${API_BASE_URL}/settings/entreprise/quitus`, {
    method,
    credentials: "include",
    headers: {
      Accept: "application/json",
      "X-Requested-With": "XMLHttpRequest",
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || "Erreur lien Quitus");
  }
  return data;
}

function mapApiLink(data, companyId = getGieCompanyId()) {
  if (!data?.withQuitus || !data.societeId) return null;
  const raw = data.link && typeof data.link === "object" ? data.link : {};
  const lien = enrichirLienQuitus({
    companyId: String(raw.companyId || companyId),
    societeId: String(data.societeId || raw.societeId || ""),
    legalName: String(raw.legalName || ""),
    currencyCode: String(raw.currencyCode || ""),
    countryCode: String(raw.countryCode || ""),
    groupeId: String(raw.groupeId || ""),
    groupeLibelle: String(raw.groupeLibelle || ""),
    filialeCode: String(raw.filialeCode || ""),
    filialeNom: String(raw.filialeNom || ""),
    linkedAt: String(raw.linkedAt || ""),
  });
  if (lien && data.quitusGie && typeof data.quitusGie === "object") {
    lien.quitusGie = data.quitusGie;
  }
  if (lien && data.sync && typeof data.sync === "object") {
    lien.sync = data.sync;
  }
  return lien;
}

/** @returns {string} */
export function getGieCompanyId() {
  const user = authService.getUser();
  const id = user?.companyId;
  return id == null || id === "" ? "" : String(id);
}

/**
 * Liste des sociétés Quitus proposées pour le rattachement.
 * @returns {Promise<SocieteQuitusVue[]>}
 */
export async function listSocietesQuitusPourLien() {
  if (USE_MOCK_JSON) {
    return SOCIETES_QUITUS_MOCK.map((s) => ({ ...s }));
  }
  try {
    const liste = await listQuitusSocietes();
    if (!Array.isArray(liste) || liste.length === 0) {
      return SOCIETES_QUITUS_MOCK.map((s) => ({ ...s }));
    }
    const parId = new Map(
      liste.map((item) => [String(item.id || ""), item]),
    );
    return liste.map((item) => normaliserSocieteQuitus(item, parId));
  } catch {
    return SOCIETES_QUITUS_MOCK.map((s) => ({ ...s }));
  }
}

/**
 * Cache local (synchrone) — préférer `fetchLienQuitus` au chargement.
 * @param {string} [companyId]
 * @returns {LienQuitus | null}
 */
export function getLienQuitus(companyId = getGieCompanyId()) {
  if (!companyId) return null;
  const user = authService.getUser();
  if (user && user.withQuitus === false) return null;

  const liens = lireLiens();
  const lien = liens[companyId];
  if (!lien || typeof lien !== "object" || !lien.societeId) {
    if (user?.quitusSocieteId) {
      return enrichirLienQuitus({
        companyId,
        societeId: String(user.quitusSocieteId),
        legalName: "",
        currencyCode: "",
        countryCode: "",
        groupeId: "",
        groupeLibelle: "",
        filialeCode: "",
        filialeNom: "",
        linkedAt: "",
      });
    }
    return null;
  }
  return enrichirLienQuitus({
    companyId: String(lien.companyId || companyId),
    societeId: String(lien.societeId),
    legalName: String(lien.legalName || ""),
    currencyCode: String(lien.currencyCode || ""),
    countryCode: String(lien.countryCode || ""),
    groupeId: String(lien.groupeId || ""),
    groupeLibelle: String(lien.groupeLibelle || ""),
    filialeCode: String(lien.filialeCode || ""),
    filialeNom: String(lien.filialeNom || ""),
    linkedAt: String(lien.linkedAt || ""),
  });
}

/** Charge le lien depuis l’API et met à jour le cache local. */
export async function fetchLienQuitus(companyId = getGieCompanyId()) {
  if (USE_MOCK_JSON) return getLienQuitus(companyId);
  const data = await apiQuitusLink("GET");
  const lien = mapApiLink(data, companyId);
  if (!lien) {
    clearLocal(companyId);
    return null;
  }
  persistLocal(lien);
  return lien;
}

/**
 * @param {SocieteQuitusVue} societe
 * @param {string} [companyId]
 * @returns {Promise<LienQuitus>}
 */
export async function saveLienQuitus(societe, companyId = getGieCompanyId()) {
  if (!companyId) {
    throw new Error("Aucune entreprise GIE active pour enregistrer le lien Quitus.");
  }
  if (!societe?.id) {
    throw new Error("Choisissez une société Quitus.");
  }

  /** @type {LienQuitus} */
  const lien = {
    companyId,
    societeId: String(societe.id),
    legalName: societe.legalName || "",
    currencyCode: societe.currencyCode || "",
    countryCode: societe.countryCode || "",
    groupeId: societe.groupeId || "",
    groupeLibelle: societe.groupeLibelle || "",
    filialeCode: societe.filialeCode || "",
    filialeNom: societe.filialeNom || "",
    linkedAt: new Date().toISOString(),
  };

  if (!USE_MOCK_JSON) {
    const data = await apiQuitusLink("PUT", lien);
    const fromApi = mapApiLink(data, companyId) || lien;
    persistLocal(fromApi);
    try {
      await authService.refreshSession();
    } catch {
      /* session refresh best-effort */
    }
    return fromApi;
  }

  persistLocal(lien);
  return enrichirLienQuitus(lien);
}

/** Ré-aligne les modules GIE sur Quitus GET …/gie. */
export async function syncModulesQuitus() {
  if (USE_MOCK_JSON) {
    return { synced: false, reason: "mock" };
  }
  const res = await fetch(`${API_BASE_URL}/settings/entreprise/quitus/sync-modules`, {
    method: "POST",
    credentials: "include",
    headers: {
      Accept: "application/json",
      "X-Requested-With": "XMLHttpRequest",
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || "Synchronisation modules impossible");
  }
  try {
    await authService.refreshSession();
  } catch {
    /* ignore */
  }
  return data;
}

/**
 * @param {string} [companyId]
 */
export async function clearLienQuitus(companyId = getGieCompanyId()) {
  if (!companyId) return;
  if (!USE_MOCK_JSON) {
    await apiQuitusLink("DELETE");
  }
  clearLocal(companyId);
}

/** Ids des sociétés Quitus déjà associées à une entreprise GIE (toutes entreprises). */
export function getSocieteIdsLiees() {
  return new Set(
    Object.values(lireLiens())
      .map((lien) => String(lien?.societeId || ""))
      .filter(Boolean),
  );
}

/** Société Quitus liée à l’entreprise GIE courante (id seul). */
export function getSocieteIdLiee() {
  return getLienQuitus()?.societeId || "";
}
