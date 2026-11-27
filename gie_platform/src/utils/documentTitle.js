/** Titre d’onglet navigateur — cohérent avec la marque GIE. */

export const APP_DOCUMENT_TITLE = "GIE — Gestion intégrée des entreprises";

/**
 * @param {string} [pageLabel] — libellé de page (topbar) ; omit = titre marque seul
 */
export function setDocumentTitle(pageLabel) {
  const label = String(pageLabel || "").trim();
  document.title = label ? `${label} — GIE` : APP_DOCUMENT_TITLE;
}
