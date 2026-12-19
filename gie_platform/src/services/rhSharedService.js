/**
 * Données RH partagées — admin et portail employé (même source, mêmes règles).
 */
import { getEmployeById } from "./employesService";
import { getCongesForEmploye } from "./congesService";
import { getBulletinsForEmploye, formatMontantFcfa } from "./paieService";
import { getEmployeSections } from "../utils/employeDisplay";
import {
  CONGES_PAYES_TOTAL,
  CONGES_HORS_SOLDE,
  CONGES_SUR_SOLDE,
  computeCongesSummary,
  getSoldeDisponible,
  isCongeSurSolde,
  validateCongeAgainstSolde,
} from "./congesSolde";

export {
  CONGES_PAYES_TOTAL,
  CONGES_HORS_SOLDE,
  CONGES_SUR_SOLDE,
  computeCongesSummary,
  getSoldeDisponible,
  isCongeSurSolde,
  validateCongeAgainstSolde,
};

/** Extrait le salaire de base depuis la fiche employé (admin = portail). */
export function getSalaireBaseFromEmploye(employe) {
  const fin = employe?.formData?.financier || {};
  const salaireBase = Number(fin.salaireBase || employe?.salaireBase || 0);
  return {
    salaireBase: Number.isFinite(salaireBase) && salaireBase > 0 ? salaireBase : 0,
    devise: fin.devise || "FCFA",
  };
}

/**
 * Données RH complètes d'un employé (vue admin — tous les bulletins).
 */
export async function getEmployeRhData(employeId) {
  const [employe, conges, bulletins] = await Promise.all([
    getEmployeById(employeId),
    getCongesForEmploye(employeId),
    getBulletinsForEmploye(employeId).catch(() => []),
  ]);

  if (!employe) {
    return null;
  }

  const sections = getEmployeSections(employe);
  const salaire = getSalaireBaseFromEmploye(employe);
  const congesSummary = computeCongesSummary(conges, employeId);

  return {
    employe,
    sections,
    conges,
    congesSummary,
    bulletins,
    lastBulletin: bulletins[0] || null,
    salaire,
    formatSalaireBase: () =>
      salaire.salaireBase
        ? formatMontantFcfa(salaire.salaireBase).replace(/ FCFA$/, ` ${salaire.devise}`)
        : "—",
  };
}

/**
 * Données RH portail employé (bulletins disponibles uniquement).
 */
export async function getEmployeRhDataPortal(employeId) {
  const data = await getEmployeRhData(employeId);
  if (!data) return null;

  const bulletinsDisponibles = await getBulletinsForEmploye(employeId, {
    disponibleOnly: true,
  });

  return {
    ...data,
    bulletins: bulletinsDisponibles,
    lastBulletin: bulletinsDisponibles[0] || null,
  };
}
