const STORAGE_KEY = "gie_rh_subsidiary_context";
const CONTEXT_EVENT = "gie:subsidiary-context-changed";

// Le siège revient à chaque chargement complet. Une mère choisie ne dure
// que le temps de la navigation, jusqu'au tableau de bord.
// Le drapeau évite d'effacer le contexte quand le module est réévalué (HMR).
if (typeof window !== "undefined" && !window.__gieScopeReset) {
  window.__gieScopeReset = true;
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    /* stockage indisponible */
  }
}

/** Niveau gauche : vue groupe agrégée. */
export const SCOPE_LEVEL_GROUP = "group";

function notifyContextChange() {
  window.dispatchEvent(new CustomEvent(CONTEXT_EVENT));
}

/**
 * @typedef {object} SubsidiaryContext
 * @property {'group'|'mother'|'country'} level
 * @property {string} [motherId] — id holding Quitus lié à l'entreprise GIE
 * @property {string} [motherName]
 * @property {string} [filialeCode] — code pays Quitus
 * @property {string[]} [countryCodes] — pays de l'entreprise mère (scope mother)
 * @property {string|number} [companyId] — filiale GIE si matchée
 * @property {string} [companyName]
 * @property {string} [country]
 * @property {string} [quitusSocieteId]
 * @property {string|number|null} [ownerCompanyId] — companyId GIE propriétaire du scope
 */

/**
 * @param {Partial<SubsidiaryContext>} payload
 */
export function setScopeContext(payload = {}) {
  const level = String(payload.level || SCOPE_LEVEL_GROUP);
  const motherId = String(payload.motherId || "");
  const filialeCode = String(payload.filialeCode || "").toUpperCase();
  const countryCodes = Array.isArray(payload.countryCodes)
    ? payload.countryCodes
        .map((c) => String(c || "").toUpperCase())
        .filter(Boolean)
    : String(payload.countryCodes || "")
        .split(",")
        .map((c) => c.trim().toUpperCase())
        .filter(Boolean);
  const companyId =
    payload.companyId != null && payload.companyId !== ""
      ? Number(payload.companyId)
      : null;
  const ownerCompanyId =
    payload.ownerCompanyId != null && payload.ownerCompanyId !== ""
      ? Number(payload.ownerCompanyId)
      : null;

  sessionStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      level,
      motherId,
      motherName: String(payload.motherName || ""),
      filialeCode,
      countryCodes,
      companyId: Number.isFinite(companyId) && companyId > 0 ? companyId : null,
      companyName: String(payload.companyName || ""),
      country: String(payload.country || ""),
      quitusSocieteId: String(payload.quitusSocieteId || ""),
      ownerCompanyId:
        Number.isFinite(ownerCompanyId) && ownerCompanyId > 0
          ? ownerCompanyId
          : null,
    }),
  );
  notifyContextChange();
}

/**
 * @param {string|number} companyId
 * @param {string} [companyName]
 * @param {{ country?: string, quitusSocieteId?: string, motherId?: string, motherName?: string, filialeCode?: string, level?: string, ownerCompanyId?: string|number }} [extras]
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
    ownerCompanyId: extras.ownerCompanyId,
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
        ownerCompanyId: parsed.ownerCompanyId
          ? Number(parsed.ownerCompanyId)
          : null,
      };
    }
    if (!parsed.level && !parsed.companyId && !parsed.motherId) return null;
    const countryCodes = Array.isArray(parsed.countryCodes)
      ? parsed.countryCodes.map((c) => String(c || "").toUpperCase()).filter(Boolean)
      : String(parsed.countryCodes || "")
          .split(",")
          .map((c) => c.trim().toUpperCase())
          .filter(Boolean);

    return {
      level:
        parsed.level ||
        (parsed.companyId
          ? "country"
          : parsed.motherId
            ? "mother"
            : SCOPE_LEVEL_GROUP),
      motherId: String(parsed.motherId || ""),
      motherName: String(parsed.motherName || ""),
      filialeCode: String(parsed.filialeCode || "").toUpperCase(),
      countryCodes,
      companyId: parsed.companyId ? Number(parsed.companyId) : null,
      companyName: String(parsed.companyName || ""),
      country: String(parsed.country || ""),
      quitusSocieteId: String(parsed.quitusSocieteId || ""),
      ownerCompanyId: parsed.ownerCompanyId
        ? Number(parsed.ownerCompanyId)
        : null,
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
export function setGroupScope(extras = {}) {
  setScopeContext({
    level: SCOPE_LEVEL_GROUP,
    ownerCompanyId: extras.ownerCompanyId,
  });
}

export { CONTEXT_EVENT as SUBSIDIARY_CONTEXT_EVENT };

/**
 * Entreprise dont les écrans opérationnels lisent les données.
 * Filiale choisie : cette filiale. Mère seule : la mère elle-même.
 * Vue groupe : null, l'API garde l'entreprise du compte.
 * @returns {number | null}
 */
export function operationalCompanyId() {
  const ctx = getSubsidiaryContext();
  if (ctx?.level === "country" && ctx.companyId) {
    const id = Number(ctx.companyId);
    return Number.isFinite(id) && id > 0 ? id : null;
  }
  if (ctx?.level === "mother" && ctx.motherId) {
    const id = Number(ctx.motherId);
    return Number.isFinite(id) && id > 0 ? id : null;
  }
  return null;
}

/** Nom de l'entreprise affichée, ou le nom de repli (compte connecté). */
export function operationalCompanyName(fallbackName = "") {
  const ctx = getSubsidiaryContext();
  if (ctx?.level === "country" && ctx.companyName) return ctx.companyName;
  if (ctx?.level === "mother" && ctx.motherName) return ctx.motherName;
  return fallbackName;
}

/**
 * En-têtes des écrans opérationnels.
 * Le tableau de bord garde `subsidiaryAwareHeaders`, qui envoie `x-mother-id`
 * pour rester consolidé.
 */
export function operationalScopeHeaders(baseHeaders = {}) {
  const ctx = getSubsidiaryContext();
  if (!ctx) return baseHeaders;

  const companyId = operationalCompanyId();
  if (companyId) {
    return { ...baseHeaders, "x-company-id": String(companyId) };
  }

  if (ctx.level === "country" && ctx.filialeCode) {
    return {
      ...baseHeaders,
      "x-scope-countries": String(ctx.filialeCode).toUpperCase(),
    };
  }

  return baseHeaders;
}

/** Headers API avec contexte groupe / mère / filiale si actif (holding admin). */
export function subsidiaryAwareHeaders(baseHeaders = {}) {
  const ctx = getSubsidiaryContext();
  if (!ctx) return baseHeaders;

  if (ctx.level === "country" && ctx.companyId) {
    return { ...baseHeaders, "x-company-id": String(ctx.companyId) };
  }

  if (ctx.level === "country" && ctx.filialeCode) {
    return {
      ...baseHeaders,
      "x-scope-countries": String(ctx.filialeCode).toUpperCase(),
    };
  }

  if (ctx.level === "mother") {
    const headers = { ...baseHeaders };
    if (ctx.motherId) {
      headers["x-mother-id"] = String(ctx.motherId);
    }
    const codes = Array.isArray(ctx.countryCodes)
      ? ctx.countryCodes.filter(Boolean)
      : [];
    if (codes.length) {
      headers["x-scope-countries"] = codes.join(",");
    }
    return headers;
  }

  return baseHeaders;
}
