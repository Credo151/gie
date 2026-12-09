/**
 * Périmètre comptable Quitus pour une entreprise GIE liée.
 * Le holding d’inscription (organization_type=holding) n’a souvent pas d’exercice :
 * on bascule alors sur la société opérationnelle fille.
 */

import { getSocieteIdLiee } from "./quitusLinkService";
import { getSubsidiaryContext } from "./subsidiaryContext";

function pid(s) {
  return String(s?.parent_company_id || s?.parentCompanyId || "");
}

function sid(s) {
  return String(s?.id || "");
}

export function estHoldingQuitus(s) {
  const org = String(s?.organization_type || s?.organizationType || "").toLowerCase();
  return org === "holding" && !pid(s);
}

/**
 * Holding lié + toutes les sociétés descendantes.
 * @param {any[]} list
 * @param {string} [racineId]
 */
export function perimetreSocietesQuitus(list, racineId = getSocieteIdLiee()) {
  const items = Array.isArray(list) ? list : [];
  const root = String(racineId || "").trim();
  if (!root) return [];

  const byId = new Map(items.map((s) => [sid(s), s]));
  if (!byId.has(root)) return [];

  const out = [];
  const seen = new Set();
  const visit = (id) => {
    const key = String(id);
    if (!key || seen.has(key)) return;
    seen.add(key);
    const node = byId.get(key);
    if (!node) return;
    out.push(node);
    for (const s of items) {
      if (pid(s) === key) visit(sid(s));
    }
  };
  visit(root);
  return out;
}

/**
 * Société à lire en vue « siège » : fille opérationnelle du holding, sinon première non-holding.
 * @param {any[]} perimetre
 * @param {string} [racineId]
 */
export function societeSiegePourResume(perimetre, racineId = getSocieteIdLiee()) {
  const root = String(racineId || "").trim();
  const list = Array.isArray(perimetre) ? perimetre : [];
  if (!list.length) return "";

  const enfants = list.filter((s) => pid(s) === root && !estHoldingQuitus(s));
  if (enfants.length > 0) return sid(enfants[0]);

  const operationnelle = list.find((s) => !estHoldingQuitus(s));
  if (operationnelle) return sid(operationnelle);

  return sid(list[0]);
}

/**
 * Résout l’id Quitus à afficher selon la barre Filiale (contexte GIE).
 * @param {any[]} perimetre
 * @param {string[]} [filialesQuitusIds]
 */
export function societeIdPourContexteCompta(perimetre, filialesQuitusIds = []) {
  const list = Array.isArray(perimetre) ? perimetre : [];
  if (!list.length) return "";

  const ctx = getSubsidiaryContext();
  const liee = getSocieteIdLiee();

  if (ctx?.quitusSocieteId) {
    const id = String(ctx.quitusSocieteId);
    if (list.some((s) => sid(s) === id)) return id;
  }

  if (ctx?.companyId && filialesQuitusIds?.length) {
    const match = filialesQuitusIds.find((id) =>
      list.some((s) => sid(s) === String(id)),
    );
    if (match) return String(match);
  }

  // Siège / aucune filiale → société opérationnelle (pas le holding coquille).
  if (!ctx?.companyId) {
    return societeSiegePourResume(list, liee);
  }

  return societeSiegePourResume(list, liee);
}

/**
 * Options du select Société : périmètre lié, hors holding coquille si des filles existent.
 * @param {any[]} perimetre
 */
export function optionsSocietesCompta(perimetre) {
  const list = Array.isArray(perimetre) ? perimetre : [];
  const hasOps = list.some((s) => !estHoldingQuitus(s));
  if (!hasOps) return list;
  return list.filter((s) => !estHoldingQuitus(s));
}
