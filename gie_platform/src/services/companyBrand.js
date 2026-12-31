import { getEntrepriseProfile } from "./entrepriseService";
import {
  operationalCompanyId,
  operationalCompanyName,
} from "./subsidiaryContext";

/** Émis après enregistrement du logo entreprise. */
export const COMPANY_LOGO_EVENT = "gie:company-logo-changed";

const USER_KEY = "user";
const BRAND_STORE_KEY = "gie_company_brand";

let cache = {
  companyId: null,
  logoUrl: null,
  companyName: "",
  loaded: false,
  promise: null,
};

function readSessionCompany() {
  try {
    const user = JSON.parse(localStorage.getItem(USER_KEY) || "null");
    return {
      companyId: operationalCompanyId() || user?.companyId || null,
      companyName: operationalCompanyName(user?.companyName || ""),
    };
  } catch {
    return {
      companyId: operationalCompanyId(),
      companyName: operationalCompanyName(""),
    };
  }
}

function readStoredBrand(companyId) {
  try {
    const raw = sessionStorage.getItem(BRAND_STORE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (!parsed || String(parsed.companyId) !== String(companyId)) return null;
    return {
      logoUrl: parsed.logoUrl || null,
      companyName: parsed.companyName || "",
    };
  } catch {
    return null;
  }
}

function writeStoredBrand() {
  try {
    if (cache.companyId == null || !cache.loaded) {
      sessionStorage.removeItem(BRAND_STORE_KEY);
      return;
    }
    sessionStorage.setItem(
      BRAND_STORE_KEY,
      JSON.stringify({
        companyId: cache.companyId,
        logoUrl: cache.logoUrl,
        companyName: cache.companyName,
      }),
    );
  } catch {
    /* ignore */
  }
}

function emitBrand() {
  try {
    window.dispatchEvent(
      new CustomEvent(COMPANY_LOGO_EVENT, {
        detail: { logoUrl: cache.logoUrl, companyName: cache.companyName },
      }),
    );
  } catch {
    /* ignore */
  }
}

/** Lecture synchrone du logo déjà connu (évite d'afficher KP GIE au chargement). */
export function peekCompanyBrand() {
  const session = readSessionCompany();
  const companyId = session.companyId;
  if (!companyId) {
    return { logoUrl: null, companyName: "", loaded: true };
  }
  if (cache.loaded && String(cache.companyId) === String(companyId)) {
    return {
      logoUrl: cache.logoUrl,
      companyName: cache.companyName,
      loaded: true,
    };
  }
  const stored = readStoredBrand(companyId);
  if (stored) {
    cache = {
      companyId,
      logoUrl: stored.logoUrl,
      companyName: stored.companyName || session.companyName || "",
      loaded: true,
      promise: null,
    };
    return {
      logoUrl: cache.logoUrl,
      companyName: cache.companyName,
      loaded: true,
    };
  }
  return {
    logoUrl: null,
    companyName: session.companyName || "",
    loaded: false,
  };
}

export function notifyCompanyLogoChanged(logoUrl, companyName = "") {
  const session = readSessionCompany();
  cache = {
    companyId: session.companyId ?? cache.companyId,
    logoUrl: logoUrl || null,
    companyName: companyName || cache.companyName || session.companyName || "",
    loaded: true,
    promise: null,
  };
  writeStoredBrand();
  emitBrand();
}

export function clearCompanyBrandCache() {
  cache = {
    companyId: null,
    logoUrl: null,
    companyName: "",
    loaded: false,
    promise: null,
  };
  try {
    sessionStorage.removeItem(BRAND_STORE_KEY);
  } catch {
    /* ignore */
  }
  try {
    window.dispatchEvent(
      new CustomEvent(COMPANY_LOGO_EVENT, {
        detail: { logoUrl: null, companyName: "" },
      }),
    );
  } catch {
    /* ignore */
  }
}

/**
 * Logo + nom de l'entreprise connectée (cache court).
 * @returns {Promise<{ logoUrl: string|null, companyName: string }>}
 */
export async function getCompanyBrand({ force = false } = {}) {
  const session = readSessionCompany();
  const companyId = session.companyId;
  if (!companyId) {
    return { logoUrl: null, companyName: "" };
  }

  if (!force) peekCompanyBrand();

  if (
    !force &&
    cache.loaded &&
    String(cache.companyId) === String(companyId)
  ) {
    // Rafraîchir en arrière-plan pour ne pas garder un logo périmé.
    if (!cache.promise) {
      cache.promise = refreshCompanyBrand(companyId, session);
    }
    return { logoUrl: cache.logoUrl, companyName: cache.companyName };
  }

  if (
    !force &&
    cache.promise &&
    String(cache.companyId) === String(companyId)
  ) {
    return cache.promise;
  }

  cache.companyId = companyId;
  cache.promise = refreshCompanyBrand(companyId, session);
  return cache.promise;
}

function refreshCompanyBrand(companyId, session) {
  return getEntrepriseProfile()
    .then((profile) => {
      cache.companyId = companyId;
      cache.logoUrl = profile?.logoUrl || null;
      cache.companyName =
        profile?.companyName || session.companyName || "";
      cache.loaded = true;
      cache.promise = null;
      writeStoredBrand();
      emitBrand();
      return { logoUrl: cache.logoUrl, companyName: cache.companyName };
    })
    .catch(() => {
      // Ne pas figer un échec réseau : prochain appel pourra retenter.
      cache.promise = null;
      if (!cache.loaded) cache.loaded = false;
      return {
        logoUrl: cache.logoUrl || null,
        companyName: session.companyName || cache.companyName || "",
      };
    });
}
