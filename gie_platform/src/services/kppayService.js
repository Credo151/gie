import { API_BASE_URL, USE_MOCK_JSON } from "./dataConfig";
import { PASSERELLE_HEBERGEE, PASSERELLE_INTEGREE } from "../utils/invoicePayment";

export const KPPAY_ID = "gw-kppay";
export const KPPAY_NAME = "KPPAY";
const STORAGE_KEY = "gie_platform_kppay";

export const DEFAULT_KPPAY = {
  id: KPPAY_ID,
  nom: KPPAY_NAME,
  canal: "En ligne",
  hebergement: PASSERELLE_INTEGREE,
  devises: "USD, EUR, XOF",
  statut: "Actif",
  lienBase: "https://pay.kppay.ci/checkout",
};

function authHeaders(extra = {}) {
  return {
    "X-Requested-With": "XMLHttpRequest",
    ...extra,
  };
}

async function apiFetch(url, options = {}) {
  return fetch(url, {
    credentials: "include",
    ...options,
    headers: {
      ...authHeaders(),
      ...(options.headers || {}),
    },
  });
}

export function normalizeKppay(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  return {
    id: KPPAY_ID,
    nom: KPPAY_NAME,
    canal: String(src.canal || DEFAULT_KPPAY.canal).trim() || DEFAULT_KPPAY.canal,
    hebergement:
      src.hebergement === PASSERELLE_HEBERGEE
        ? PASSERELLE_HEBERGEE
        : PASSERELLE_INTEGREE,
    devises:
      String(src.devises || DEFAULT_KPPAY.devises).trim() || DEFAULT_KPPAY.devises,
    statut: src.statut === "Inactif" ? "Inactif" : "Actif",
    lienBase: String(src.lienBase || "").trim(),
  };
}

function readMock() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return normalizeKppay(DEFAULT_KPPAY);
    return normalizeKppay(JSON.parse(raw));
  } catch {
    return normalizeKppay(DEFAULT_KPPAY);
  }
}

function writeMock(value) {
  const next = normalizeKppay(value);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  return next;
}

export function isKppayActive(kppay) {
  return normalizeKppay(kppay).statut === "Actif";
}

export function kppayAsPasserelle(kppay) {
  const next = normalizeKppay(kppay);
  return isKppayActive(next) ? next : null;
}

export async function getKppayConfig() {
  if (USE_MOCK_JSON) return readMock();
  const res = await apiFetch(`${API_BASE_URL}/paiement/kppay`);
  if (!res.ok) {
    const error = await res.json().catch(() => ({ message: "Impossible de charger KPPAY" }));
    throw new Error(error.message || "Impossible de charger KPPAY");
  }
  const saved = normalizeKppay(await res.json());
  writeMock(saved);
  return saved;
}

export async function updateKppayConfig(payload) {
  const next = normalizeKppay(payload);
  if (next.hebergement === PASSERELLE_HEBERGEE && !next.lienBase) {
    throw new Error("L’URL hébergée KPPAY est requise.");
  }
  if (USE_MOCK_JSON) return writeMock(next);
  const res = await apiFetch(`${API_BASE_URL}/admin/platform/kppay`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(next),
  });
  if (!res.ok) {
    const error = await res.json().catch(() => ({ message: "Erreur API" }));
    throw new Error(error.message || "Impossible d’enregistrer KPPAY.");
  }
  const saved = normalizeKppay(await res.json());
  writeMock(saved);
  return saved;
}
