import { API_BASE_URL, USE_MOCK_JSON } from "./dataConfig";
import authService from "./authService";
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
  companyPhone: "",
  email: "",
  website: "",
  employeeCount: "",
  taxId: "",
  contactRole: "",
  message: "",
  documents: [],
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
    phone: settings.phone || settings.companyPhone || "",
    companyPhone: settings.companyPhone || settings.phone || "",
    email: settings.email || "",
    website: settings.website || "",
    employeeCount: settings.employeeCount || "",
    taxId: settings.taxId || "",
    contactRole: settings.contactRole || "",
    message: settings.message || "",
    documents: Array.isArray(settings.documents)
      ? settings.documents
      : settings.documents && typeof settings.documents === "object"
        ? Object.values(settings.documents).filter((d) => d?.fileName)
        : [],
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
          phone: base.companyPhone || base.phone,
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
    const companyPhone = String(
      profile.companyPhone ?? profile.phone ?? current.companyPhone ?? "",
    ).trim();
    const phone = String(
      profile.phone ?? profile.companyPhone ?? current.phone ?? "",
    ).trim();
    const next = {
      ...current,
      companyName: String(profile.companyName || current.companyName || "").trim(),
      country: String(profile.country ?? current.country ?? "").trim(),
      city: String(profile.city ?? current.city ?? "").trim(),
      address: String(profile.address ?? current.address ?? "").trim(),
      phone,
      companyPhone,
      email: String(profile.email ?? current.email ?? "").trim(),
      website: String(profile.website ?? current.website ?? "").trim(),
      employeeCount: String(profile.employeeCount ?? current.employeeCount ?? "").trim(),
      taxId: String(profile.taxId ?? current.taxId ?? "").trim(),
      contactRole: String(profile.contactRole ?? current.contactRole ?? "").trim(),
      message: String(profile.message ?? current.message ?? "").trim(),
      documents:
        profile.documents !== undefined ? profile.documents : current.documents,
      matriculePrefix: prefix,
      logoUrl:
        profile.logoUrl === null || profile.logoUrl === ""
          ? null
          : profile.logoUrl ?? current.logoUrl ?? null,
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

/** Demande à l'équipe GIE de changer l'effectif déclaré (non modifiable directement). */
export async function requestEmployeeCountChange(employeeCount, message = "") {
  const res = await fetch(`${API_BASE_URL}/settings/entreprise/employee-count-request`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify({ employeeCount, message }),
  });
  if (!res.ok) {
    const error = await res.json().catch(() => ({ message: "Demande impossible" }));
    throw new Error(error.message || "Demande impossible");
  }
  return res.json();
}

/** Récupère une pièce KYC (avec `url` en data URL) pour consultation / téléchargement. */
export async function getEntrepriseKycDocument(docKey, { companyId } = {}) {
  if (USE_MOCK_JSON) {
    const settings = readMockSettings();
    const docs = settings.documents;
    const found = Array.isArray(docs)
      ? docs.find((d) => d?.key === docKey)
      : docs?.[docKey];
    if (!found?.dataUrl) throw new Error("Document introuvable");
    return { ...found, url: found.dataUrl };
  }

  const qs = companyId ? `?companyId=${encodeURIComponent(companyId)}` : "";
  const res = await fetch(
    `${API_BASE_URL}/settings/entreprise/documents/${encodeURIComponent(docKey)}${qs}`,
    { headers: authHeaders() },
  );
  if (!res.ok) {
    const error = await res.json().catch(() => ({ message: "Document introuvable" }));
    throw new Error(error.message || "Document introuvable");
  }
  return res.json();
}

/** @returns {Promise<{ companyName: string, matriculePrefix: string, nextMatriculePreview: string }>} */
export async function getEntrepriseSettings({ scoped = false } = {}) {
  if (USE_MOCK_JSON) {
    return toPublicSettings(readMockSettings());
  }

  if (authService.getUser()?.role === "employee") {
    const res = await fetch(`${API_BASE_URL}/employee/entreprise`);
    if (!res.ok) throw new Error("Impossible de charger la configuration entreprise");
    return res.json();
  }

  const res = await fetch(`${API_BASE_URL}/settings/entreprise`, {
    headers: scoped ? subsidiaryAwareHeaders(authHeaders()) : authHeaders(),
  });
  if (!res.ok) throw new Error("Impossible de charger la configuration entreprise");
  return res.json();
}

/**
 * Entreprise courante et, pour un siège / une mère, ses entités du groupe, avec leur adresse.
 * @returns {Promise<Array<{ id, name, companyType, status, motherName, country, city, address, phone, isCurrent }>>}
 */
export async function getEntrepriseLocations() {
  if (USE_MOCK_JSON) {
    const settings = toPublicSettings(readMockSettings());
    return [
      {
        id: settings.companyId,
        name: settings.companyName,
        companyType: settings.companyType,
        status: "active",
        motherName: "",
        country: settings.country,
        city: settings.city,
        address: settings.address,
        phone: settings.companyPhone,
        isCurrent: true,
      },
    ];
  }
  const res = await fetch(`${API_BASE_URL}/settings/entreprise/locations`, {
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error("Impossible de charger les adresses de l'entreprise");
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
