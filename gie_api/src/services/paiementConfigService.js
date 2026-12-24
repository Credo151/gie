import { many, one, run, tx } from "../db/client.js";
import { ensureCompanySettings } from "./companySettingsService.js";

/**
 * Configuration des paiements de l'entreprise (modes, comptes bancaires, conditions,
 * sécurité), stockée en JSON dans company_settings.paiement_json.
 * Les passerelles ne sont pas stockées ici : KPPAY est configuré par la plateforme.
 */

const sharedClient = { many, one, run };
const SECTIONS = ["modes", "comptes", "conditions"];
const SECURITE_KEYS = [
  "confirmationPin",
  "doubleValidationVirement",
  "masquerIban",
  "journalTentatives",
];
const MAX_ITEMS = 100;
const MAX_FIELD_LENGTH = 500;

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function cleanItem(item) {
  if (!item || typeof item !== "object" || Array.isArray(item)) return null;
  const out = {};
  for (const [key, value] of Object.entries(item)) {
    if (value == null) continue;
    if (typeof value === "boolean" || typeof value === "number") out[key] = value;
    else if (typeof value === "string") out[key] = value.slice(0, MAX_FIELD_LENGTH);
  }
  return out.id ? out : null;
}

export function normalizePaiementConfig(raw = {}) {
  const config = {};
  for (const section of SECTIONS) {
    const list = raw[section];
    if (list !== undefined && !Array.isArray(list)) {
      throw httpError(400, `Section « ${section} » invalide : liste attendue.`);
    }
    if ((list || []).length > MAX_ITEMS) {
      throw httpError(400, `Section « ${section} » : ${MAX_ITEMS} éléments au maximum.`);
    }
    config[section] = (list || []).map(cleanItem).filter(Boolean);
  }
  const securite = raw.securite && typeof raw.securite === "object" ? raw.securite : {};
  config.securite = Object.fromEntries(SECURITE_KEYS.map((key) => [key, Boolean(securite[key])]));
  return config;
}

function parseStored(json) {
  if (!json) return null;
  try {
    return JSON.parse(json);
  } catch {
    return null;
  }
}

/** @returns {Promise<{ configured: boolean, config: ReturnType<typeof normalizePaiementConfig> }>} */
export async function getPaiementConfig(companyId, db = sharedClient) {
  const row = await db.one("SELECT paiement_json FROM company_settings WHERE company_id = ?", [
    companyId,
  ]);
  const stored = parseStored(row?.paiement_json);
  return { configured: Boolean(stored), config: normalizePaiementConfig(stored || {}) };
}

export async function savePaiementConfig(companyId, raw) {
  const config = normalizePaiementConfig(raw || {});
  return tx(async (db) => {
    await ensureCompanySettings(db, companyId);
    await db.run(
      "UPDATE company_settings SET paiement_json = ?, updated_at = CURRENT_TIMESTAMP WHERE company_id = ?",
      [JSON.stringify(config), companyId],
    );
    return getPaiementConfig(companyId, db);
  });
}
