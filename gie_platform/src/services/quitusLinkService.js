/**
 * Lien Entreprise GIE ↔ Société Quitus (front d’abord).
 *
 * Architecture :
 * - Une entreprise GIE (companyId) a au plus une société Quitus associée.
 * - Le snapshot (groupe / filiale / nom) est stocké localement pour l’UI.
 * - La compta lit ce lien plutôt qu’un id orphelin dans le navigateur.
 * - Plus tard : persistance API GIE + métadonnées renvoyées par Quitus.
 */

import authService from "./authService";
import { USE_MOCK_JSON } from "./dataConfig";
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
      // Démo locale si l’API ne renvoie rien (compte service non branché).
      return SOCIETES_QUITUS_MOCK.map((s) => ({ ...s }));
    }
    return liste.map((item) => normaliserSocieteQuitus(item));
  } catch {
    return SOCIETES_QUITUS_MOCK.map((s) => ({ ...s }));
  }
}

/**
 * @param {string} [companyId]
 * @returns {LienQuitus | null}
 */
export function getLienQuitus(companyId = getGieCompanyId()) {
  if (!companyId) return null;
  const liens = lireLiens();
  const lien = liens[companyId];
  if (!lien || typeof lien !== "object" || !lien.societeId) return null;
  const base = {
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
  };
  const enrichi = enrichirLienQuitus(base);
  // Persiste le complément (groupe / filiale) pour les prochains chargements.
  if (
    enrichi.groupeLibelle !== base.groupeLibelle ||
    enrichi.filialeNom !== base.filialeNom ||
    enrichi.groupeId !== base.groupeId
  ) {
    liens[companyId] = { ...lien, ...enrichi };
    ecrireLiens(liens);
  }
  return enrichi;
}

/**
 * @param {SocieteQuitusVue} societe
 * @param {string} [companyId]
 * @returns {LienQuitus}
 */
export function saveLienQuitus(societe, companyId = getGieCompanyId()) {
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

  const liens = lireLiens();
  liens[companyId] = lien;
  ecrireLiens(liens);
  localStorage.setItem(STORAGE_COMPAT_SOCIETE, lien.societeId);
  notifierLienQuitus();
  return lien;
}

/**
 * @param {string} [companyId]
 */
export function clearLienQuitus(companyId = getGieCompanyId()) {
  if (!companyId) return;
  const liens = lireLiens();
  if (!(companyId in liens)) return;
  const societeId = liens[companyId]?.societeId;
  delete liens[companyId];
  ecrireLiens(liens);
  if (societeId && localStorage.getItem(STORAGE_COMPAT_SOCIETE) === String(societeId)) {
    localStorage.removeItem(STORAGE_COMPAT_SOCIETE);
  }
  notifierLienQuitus();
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
