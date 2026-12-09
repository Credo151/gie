const STORAGE_KEY = "gie_rh_subsidiary_context";
const CONTEXT_EVENT = "gie:subsidiary-context-changed";

function notifyContextChange() {
  window.dispatchEvent(new CustomEvent(CONTEXT_EVENT));
}

/**
 * @param {string|number} companyId
 * @param {string} [companyName]
 * @param {{ country?: string, quitusSocieteId?: string }} [extras]
 */
export function setSubsidiaryContext(companyId, companyName, extras = {}) {
  sessionStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      companyId: Number(companyId),
      companyName: String(companyName || ""),
      country: String(extras.country || ""),
      quitusSocieteId: String(extras.quitusSocieteId || ""),
    }),
  );
  notifyContextChange();
}

export function getSubsidiaryContext() {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.companyId) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearSubsidiaryContext() {
  sessionStorage.removeItem(STORAGE_KEY);
  notifyContextChange();
}

export { CONTEXT_EVENT as SUBSIDIARY_CONTEXT_EVENT };

/** Headers API avec contexte filiale si actif (holding admin). */
export function subsidiaryAwareHeaders(baseHeaders = {}) {
  const ctx = getSubsidiaryContext();
  if (!ctx?.companyId) return baseHeaders;
  return { ...baseHeaders, "x-company-id": String(ctx.companyId) };
}
