import { API_BASE_URL, USE_MOCK_JSON } from "./dataConfig";
import { subsidiaryAwareHeaders } from "./subsidiaryContext";
import {
  formatMatricule,
  maxMatriculeSequenceForPrefix,
  normalizeMatriculePrefix,
  suggestMatriculePrefix,
} from "../utils/matricule";

const STORAGE_KEY = "gie_company_settings";

const DEFAULT_SETTINGS = {
  companyName: "",
  // Pays / ville : source de vérité = filiale Quitus une fois liée.
  country: "",
  city: "",
  address: "",
  phone: "",
  email: "",
  matriculePrefix: "",
  matriculeNextSeq: 1,
  logoUrl: null,
};

function authHeaders() {
  return {};
}

function readMockSettings() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (!parsed || typeof parsed !== "object") return { ...DEFAULT_SETTINGS };
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      matriculePrefix: normalizeMatriculePrefix(
        parsed.matriculePrefix || DEFAULT_SETTINGS.matriculePrefix,
      ),
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function writeMockSettings(settings) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
}

function toPublicSettings(settings) {
  const prefix = normalizeMatriculePrefix(settings.matriculePrefix);
  const companyName = settings.companyName;
  const companyType = settings.companyType || "holding";
  const country = settings.country || "";
  const groupe =
    settings.groupe ||
    (companyType === "subsidiary"
      ? settings.parentCompanyName || companyName
      : companyName);
  const filiale =
    settings.filiale ||
    (companyType === "subsidiary" ? country || companyName : "");
  const base = {
    companyId: settings.companyId || 1,
    companyName,
    companyType,
    parentCompanyName: settings.parentCompanyName || "",
    groupe,
    filiale,
    country,
    city: settings.city || "",
    address: settings.address || "",
    phone: settings.phone || "",
    email: settings.email || "",
    logoUrl: settings.logoUrl || null,
    matriculePrefix: prefix,
    nextMatriculePreview: formatMatricule(prefix, settings.matriculeNextSeq || 1),
  };
  base.coordonnees = Array.isArray(settings.coordonnees)
    ? settings.coordonnees
    : [
        {
          id: base.companyId,
          nom: companyName,
          groupe,
          filiale,
          phone: base.phone,
          email: base.email,
          address: base.address,
        },
      ];
  return base;
}

/** @returns {Promise<object>} Profil entreprise complet */
export async function getEntrepriseProfile() {
  return getEntrepriseSettings();
}

/** @returns {Promise<object>} */
export async function updateEntrepriseProfile(profile) {
  if (USE_MOCK_JSON) {
    const current = readMockSettings();
    const prefix = normalizeMatriculePrefix(
      profile.matriculePrefix || current.matriculePrefix,
    );
    const next = {
      ...current,
      companyName: String(profile.companyName || "").trim(),
      country: String(profile.country || "").trim(),
      city: String(profile.city || "").trim(),
      address: String(profile.address || "").trim(),
      phone: String(profile.phone || "").trim(),
      email: String(profile.email || "").trim(),
      matriculePrefix: prefix,
      logoUrl:
        profile.logoUrl === null || profile.logoUrl === ""
          ? null
          : profile.logoUrl,
    };
    writeMockSettings(next);
    return toPublicSettings(next);
  }

  const res = await fetch(`${API_BASE_URL}/settings/entreprise/profile`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(),
    },
    body: JSON.stringify(profile),
  });

  if (!res.ok) {
    const error = await res.json().catch(() => ({ message: "Erreur enregistrement" }));
    throw new Error(error.message || "Erreur enregistrement");
  }

  return res.json();
}

/** @returns {Promise<{ companyName: string, matriculePrefix: string, nextMatriculePreview: string }>} */
export async function getEntrepriseSettings({ scoped = false } = {}) {
  if (USE_MOCK_JSON) {
    return toPublicSettings(readMockSettings());
  }

  const res = await fetch(`${API_BASE_URL}/settings/entreprise`, {
    headers: scoped ? subsidiaryAwareHeaders(authHeaders()) : authHeaders(),
  });
  if (!res.ok) throw new Error("Impossible de charger la configuration entreprise");
  return res.json();
}

/** @returns {Promise<{ companyName: string, matriculePrefix: string, nextMatriculePreview: string }>} */
export async function updateEntrepriseSettings({ matriculePrefix }) {
  if (USE_MOCK_JSON) {
    const current = readMockSettings();
    const prefix = normalizeMatriculePrefix(matriculePrefix);
    const next = {
      ...current,
      matriculePrefix: prefix,
    };
    writeMockSettings(next);
    return toPublicSettings(next);
  }

  const res = await fetch(`${API_BASE_URL}/settings/entreprise`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(),
    },
    body: JSON.stringify({ matriculePrefix }),
  });

  if (!res.ok) {
    const error = await res.json().catch(() => ({ message: "Erreur enregistrement" }));
    throw new Error(error.message || "Erreur enregistrement");
  }

  return res.json();
}

export async function suggestEntrepriseMatriculePrefix(companyName) {
  if (USE_MOCK_JSON) {
    return { matriculePrefix: suggestMatriculePrefix(companyName) };
  }

  const params = new URLSearchParams({ companyName: companyName || "" });
  const res = await fetch(
    `${API_BASE_URL}/settings/entreprise/suggest-prefix?${params}`,
    { headers: authHeaders() },
  );
  if (!res.ok) return { matriculePrefix: suggestMatriculePrefix(companyName) };
  return res.json();
}

/** Réserve un matricule en mode mock (localStorage). */
export function reserveMockMatriculeFromStorage(existingMatricules = []) {
  const settings = readMockSettings();
  const prefix = normalizeMatriculePrefix(settings.matriculePrefix);
  const maxExisting = maxMatriculeSequenceForPrefix(existingMatricules, prefix);
  const nextSeq = Math.max(settings.matriculeNextSeq || 1, maxExisting + 1);
  const matricule = formatMatricule(prefix, nextSeq);

  writeMockSettings({ ...settings, matriculePrefix: prefix, matriculeNextSeq: nextSeq + 1 });
  return matricule;
}

export { suggestMatriculePrefix, formatMatricule, normalizeMatriculePrefix };
