import { getEntrepriseProfile } from "./entrepriseService";

/** Émis après enregistrement du logo entreprise. */
export const COMPANY_LOGO_EVENT = "gie:company-logo-changed";

const USER_KEY = "user";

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
 companyId: user?.companyId ?? null,
 companyName: user?.companyName || "",
 };
 } catch {
 return { companyId: null, companyName: "" };
 }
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

export function clearCompanyBrandCache() {
 cache = {
 companyId: null,
 logoUrl: null,
 companyName: "",
 loaded: false,
 promise: null,
 };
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

 if (
 !force &&
 cache.loaded &&
 String(cache.companyId) === String(companyId)
 ) {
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
 cache.promise = getEntrepriseProfile()
 .then((profile) => {
 cache.logoUrl = profile?.logoUrl || null;
 cache.companyName =
 profile?.companyName || session.companyName || "";
 cache.loaded = true;
 cache.promise = null;
 return { logoUrl: cache.logoUrl, companyName: cache.companyName };
 })
 .catch(() => {
 // Ne pas figer un échec réseau : prochain appel pourra retenter.
 cache.promise = null;
 cache.loaded = false;
 return {
 logoUrl: null,
 companyName: session.companyName || cache.companyName || "",
 };
 });

 return cache.promise;
}
