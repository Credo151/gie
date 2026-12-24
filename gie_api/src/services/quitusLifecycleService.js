/**
 * Suites d'une suppression, d'un côté ou de l'autre :
 * - suppression dans GIE → rien n'est supprimé dans Quitus, Quitus est notifié ;
 * - société supprimée dans Quitus → l'entité GIE reste active (sans offre Quitus).
 * Dans les deux cas, les administrateurs concernés sont notifiés dans l'application.
 */

import { one } from "../db/client.js";
import { COMPANY_TYPE_LABELS, HOLDING } from "../constants/companyTypes.js";
import { notifierAdministrateurs } from "./adminNotificationsService.js";
import { purgerFileQuitus, transmettreNotificationQuitus } from "./quitusTiersSync.js";

const FICHES_ENTREPRISE_ADMIN = "/admin/parametres/entreprise";
const FICHE_ENTREPRISE_PLATEFORME = "/super-admin/entreprises";

/** Siège (holding) au sommet de la hiérarchie de l'entité, ou null. */
export async function trouverSiege(companyId) {
  let currentId = Number(companyId);
  const vus = new Set();
  while (currentId && !vus.has(currentId)) {
    vus.add(currentId);
    const row = await one(
      `SELECT id, parent_id, company_type FROM companies WHERE id = ?`,
      [currentId],
    );
    if (!row) return null;
    if (row.company_type === HOLDING) return Number(row.id);
    currentId = row.parent_id ? Number(row.parent_id) : 0;
  }
  return null;
}

function libelleType(type) {
  return COMPANY_TYPE_LABELS[type] || "Entreprise";
}

/**
 * Après une suppression dans GIE (entité + descendants déjà supprimés).
 * @param {{ id: number, name: string, company_type: string, parent_id: number|null, quitus_societe_id: string|null }} entite
 * @param {Array<{ id: number, name: string, company_type: string, quitus_societe_id: string|null }>} descendants
 * @param {number|null} siegeId  siège du groupe, s'il n'est pas lui-même supprimé
 */
export async function apresSuppressionGie(entite, descendants = [], siegeId = null) {
  const toutes = [entite, ...descendants];
  await purgerFileQuitus(toutes.map((e) => e.id));

  let quitus = { etat: "non_concerne" };
  const reliees = descendants.filter((e) => e.quitus_societe_id);
  if (entite.quitus_societe_id || reliees.length) {
    quitus = await transmettreNotificationQuitus(entite.id, {
      notificationId: `entite_supprimee_gie:${entite.id}`,
      evenement: "entite_supprimee_gie",
      gieCompanyId: String(entite.id),
      quitusSocieteId: entite.quitus_societe_id || null,
      companyName: entite.name,
      companyType: entite.company_type,
      parentGieCompanyId: entite.parent_id ? String(entite.parent_id) : null,
      supprimeeLe: new Date().toISOString(),
      cascade: reliees.map((e) => ({
        gieCompanyId: String(e.id),
        quitusSocieteId: e.quitus_societe_id,
        companyName: e.name,
        companyType: e.company_type,
      })),
    });
  }

  const nbDescendants = descendants.length;
  await notifierAdministrateurs({
    companyId: entite.id,
    adminCompanyIds: siegeId ? [siegeId] : [],
    superAdmins: true,
    title: `${libelleType(entite.company_type)} supprimée`,
    body:
      `${entite.name} a été supprimée de GIE` +
      (nbDescendants
        ? `, ainsi que ${nbDescendants} entité${nbDescendants > 1 ? "s" : ""} rattachée${nbDescendants > 1 ? "s" : ""}`
        : "") +
      ". Les sociétés Quitus ne sont pas supprimées.",
    companyHref: FICHES_ENTREPRISE_ADMIN,
    platformHref: FICHE_ENTREPRISE_PLATEFORME,
  });

  return { quitus };
}

/**
 * Après la suppression de sa société dans Quitus : l'entité GIE vient de perdre l'offre Quitus.
 * Notifie l'admin de l'entité, celui du siège et les super-admins.
 */
export async function apresSuppressionQuitus(entite, quitusSocieteId) {
  const siegeId = await trouverSiege(entite.id);
  await notifierAdministrateurs({
    companyId: entite.id,
    adminCompanyIds: [entite.id, siegeId].filter(Boolean),
    superAdmins: true,
    title: "Société Quitus supprimée",
    body:
      `La société Quitus de ${entite.name} (${quitusSocieteId}) a été supprimée côté Quitus. ` +
      "L'entité reste active dans GIE, sans offre Quitus ni module Finances.",
    companyHref: FICHES_ENTREPRISE_ADMIN,
    platformHref: `${FICHE_ENTREPRISE_PLATEFORME}/${entite.id}`,
  });
}
