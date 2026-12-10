const STORAGE_KEY = "gie_rh_subsidiary_context";
const CONTEXT_EVENT = "gie:subsidiary-context-changed";

/** Niveau gauche : vue groupe agrégée. */
export const SCOPE_LEVEL_GROUP = "group";

function notifyContextChange() {
  window.dispatchEvent(new CustomEvent(CONTEXT_EVENT));
}

/**
 * @typedef {object} SubsidiaryContext
 * @property {'group'|'mother'|'country'} level
 * @property {string} [motherId] — id groupe Quitus (kp-group / kp-property)
 * @property {string} [motherName]
 * @property {string} [filialeCode] — code pays Quitus
 * @property {string|number} [companyId] — filiale GIE si matchée
 * @property {string} [companyName]
 * @property {string} [country]
 * @property {string} [quitusSocieteId]
 */

/**
 * @param {Partial<SubsidiaryContext>} payload
 */
export function setScopeContext(payload = {}) {
  const level = String(payload.level || SCOPE_LEVEL_GROUP);
  const motherId = String(payload.motherId || "");
  const filialeCode = String(payload.filialeCode || "").toUpperCase();
  const companyId = payload.companyId != null && payload.companyId !== ""
    ? Number(payload.companyId)
    : null;

  sessionStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      level,
      motherId,
      motherName: String(payload.motherName || ""),
      filialeCode,
      companyId: Number.isFinite(companyId) && companyId > 0 ? companyId : null,
      companyName: String(payload.companyName || ""),
      country: String(payload.country || ""),
      quitusSocieteId: String(payload.quitusSocieteId || ""),
    }),
  );
  notifyContextChange();
}

/**
 * @param {string|number} companyId
 * @param {string} [companyName]
 * @param {{ country?: string, quitusSocieteId?: string, motherId?: string, motherName?: string, filialeCode?: string, level?: string }} [extras]
 */
export function setSubsidiaryContext(companyId, companyName, extras = {}) {
  setScopeContext({
    level: extras.level || "country",
    motherId: extras.motherId || "",
    motherName: extras.motherName || "",
    filialeCode: extras.filialeCode || "",
    companyId,
    companyName,
    country: extras.country || "",
    quitusSocieteId: extras.quitusSocieteId || "",
  });
}

/** @returns {SubsidiaryContext | null} */
export function getSubsidiaryContext() {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    // Ancien format : seulement companyId → traité comme pays.
    if (parsed.companyId && !parsed.level) {
      return {
        level: "country",
        motherId: "",
        motherName: "",
        filialeCode: "",
        companyId: Number(parsed.companyId),
        companyName: String(parsed.companyName || ""),
        country: String(parsed.country || ""),
        quitusSocieteId: String(parsed.quitusSocieteId || ""),
      };
    }
    if (!parsed.level && !parsed.companyId && !parsed.motherId) return null;
    return {
      level: parsed.level || (parsed.companyId ? "country" : parsed.motherId ? "mother" : SCOPE_LEVEL_GROUP),
      motherId: String(parsed.motherId || ""),
      motherName: String(parsed.motherName || ""),
      filialeCode: String(parsed.filialeCode || "").toUpperCase(),
      companyId: parsed.companyId ? Number(parsed.companyId) : null,
      companyName: String(parsed.companyName || ""),
      country: String(parsed.country || ""),
      quitusSocieteId: String(parsed.quitusSocieteId || ""),
    };
  } catch {
    return null;
  }
}

export function clearSubsidiaryContext() {
  sessionStorage.removeItem(STORAGE_KEY);
  notifyContextChange();
}

/** Remet la vue groupe (aucune mère / pays). */
export function setGroupScope() {
  setScopeContext({ level: SCOPE_LEVEL_GROUP });
}

export { CONTEXT_EVENT as SUBSIDIARY_CONTEXT_EVENT };

/** Headers API avec contexte filiale si actif (holding admin). */
export function subsidiaryAwareHeaders(baseHeaders = {}) {
  const ctx = getSubsidiaryContext();
  if (!ctx?.companyId) return baseHeaders;
  return { ...baseHeaders, "x-company-id": String(ctx.companyId) };
}
