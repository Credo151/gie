import { clearSubsidiaryContext } from "./subsidiaryContext";
import { clearCompanyBrandCache } from "./companyBrand";

const KEYS_LOCAL = [
  "gie_quitus_societe_id",
  "gie_quitus_company_links",
  "gie_admin_scope",
];

const KEYS_SESSION = [
  "gie_rh_subsidiary_context",
  "gie_admin_scope",
];

/**
 * Nettoie les caches navigateur liés à une entreprise / Quitus
 * (à appeler au logout et au changement de companyId).
 */
export function clearCompanyScopedCaches() {
  try {
    clearSubsidiaryContext();
  } catch {
    /* ignore */
  }
  try {
    clearCompanyBrandCache();
  } catch {
    /* ignore */
  }
  for (const key of KEYS_LOCAL) {
    try {
      localStorage.removeItem(key);
    } catch {
      /* ignore */
    }
  }
  for (const key of KEYS_SESSION) {
    try {
      sessionStorage.removeItem(key);
    } catch {
      /* ignore */
    }
  }
  // Anciennes clés contextuelles éventuelles.
  try {
    const sessionKeys = [];
    for (let i = 0; i < sessionStorage.length; i += 1) {
      const key = sessionStorage.key(i);
      if (key && key.startsWith("gie_rh_subsidiary_context")) {
        sessionKeys.push(key);
      }
    }
    sessionKeys.forEach((key) => sessionStorage.removeItem(key));
  } catch {
    /* ignore */
  }
}
