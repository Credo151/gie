import { many, one, run, tx } from "../db/client.js";
import { FISCAL_PRESETS, findFiscalPreset } from "../constants/fiscalPresets.js";
import { ARRONDIS_NET, normalizeCotisations } from "../domain/payroll.js";
import { ensureCompanySettings } from "./companySettingsService.js";

/*
 * Configuration fiscale d'une entreprise (Paramètres › Configurations fiscales) :
 * général, taxes de facturation, cotisations de paie, mentions légales.
 * Stockée en JSON dans company_settings.fiscal_json.
 */
const sharedClient = { many, one, run };
const MAX_TAXES = 50;

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

const cleanText = (value, maxLength) => String(value ?? "").trim().slice(0, maxLength);

function normalizeTaxes(raw) {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw)) throw httpError(400, "Taxes : liste attendue");
  if (raw.length > MAX_TAXES) throw httpError(400, `${MAX_TAXES} taxes maximum`);

  let defaultFound = false;
  return raw.map((item, index) => {
    const nom = cleanText(item?.nom, 80);
    if (!nom) throw httpError(400, `Taxe ${index + 1} : nom requis`);
    const taux = Number(String(item?.taux ?? "0").replace(",", "."));
    if (!Number.isFinite(taux) || taux < 0 || taux > 100) {
      throw httpError(400, `Taxe « ${nom} » : taux entre 0 et 100 attendu`);
    }
    const defaut = item?.defaut === "Oui" && !defaultFound;
    if (defaut) defaultFound = true;
    return {
      id: cleanText(item?.id || `tax-${index + 1}`, 64),
      nom,
      taux: String(taux),
      defaut: defaut ? "Oui" : "Non",
      statut: item?.statut === "Inactif" ? "Inactif" : "Actif",
    };
  });
}

function normalizeConfig(raw = {}) {
  const general = raw.general || {};
  const mentions = raw.mentions || {};
  return {
    general: {
      pays: cleanText(general.pays, 80),
      devise: cleanText(general.devise || "XOF", 10),
      arrondi: general.arrondi === "2decimales" ? "2decimales" : "entier",
      arrondiNet: ARRONDIS_NET.includes(Number(general.arrondiNet)) ? Number(general.arrondiNet) : 0,
      numeroFiscal: cleanText(general.numeroFiscal, 60),
      codeNaf: cleanText(general.codeNaf, 16),
      urssaf: cleanText(general.urssaf, 40),
      bulletinTemplateId: cleanText(general.bulletinTemplateId, 40),
    },
    taxes: normalizeTaxes(raw.taxes),
    cotisations: normalizeCotisations(raw.cotisations),
    mentions: {
      facture: cleanText(mentions.facture, 2000),
      bulletin: cleanText(mentions.bulletin, 2000),
    },
  };
}

function defaultConfig(country) {
  const preset = findFiscalPreset(country);
  return normalizeConfig({
    general: {
      pays: preset?.country || country || "",
      devise: preset?.devise || "XOF",
      arrondi: preset?.arrondi,
    },
    taxes: preset?.taxes || [],
    cotisations: preset?.cotisations || [],
  });
}

/** Options de calcul de la paie : décimales selon l'arrondi des montants, arrondi du net. */
export function payrollOptions(config) {
  return {
    decimales: config?.general?.arrondi === "2decimales" ? 2 : 0,
    arrondiNet: config?.general?.arrondiNet || 0,
  };
}

async function companyCountry(db, companyId) {
  const row = await db.one(
    `SELECT c.country AS company_country, s.country AS settings_country
     FROM companies c LEFT JOIN company_settings s ON s.company_id = c.id
     WHERE c.id = ?`,
    [companyId],
  );
  return cleanText(row?.company_country || row?.settings_country, 80);
}

function parseStored(json) {
  if (!json) return null;
  try {
    return JSON.parse(json);
  } catch {
    return null;
  }
}

/**
 * Sans configuration enregistrée : modèle du pays de l'entreprise (s'il existe).
 * `country` : pays de l'entreprise ; `companyPreset` : nom du modèle de ce pays, ou null.
 * @returns {Promise<{ configured: boolean, country: string, companyPreset: string|null, config: ReturnType<typeof normalizeConfig>, presets: object[] }>}
 */
export async function getFiscalSettings(companyId, db = sharedClient) {
  const row = await db.one("SELECT fiscal_json FROM company_settings WHERE company_id = ?", [companyId]);
  const stored = parseStored(row?.fiscal_json);
  const config = stored ? normalizeConfig(stored) : defaultConfig(await companyCountry(db, companyId));
  const country = config.general.pays || (await companyCountry(db, companyId));
  return {
    configured: Boolean(stored),
    country,
    companyPreset: findFiscalPreset(country)?.country || null,
    config,
    presets: FISCAL_PRESETS.map((preset) => ({
      country: preset.country,
      devise: preset.devise,
      arrondi: preset.arrondi,
      taxes: normalizeTaxes(preset.taxes),
      cotisations: normalizeCotisations(preset.cotisations),
    })),
  };
}

/**
 * @param {{ keepGeneral?: boolean }} [options] `keepGeneral` : la section « Général »
 *   (pays, devise, arrondis, identifiants) reste celle en base — elle est fixée à la
 *   création de l'entreprise et seule la plateforme peut la corriger.
 */
export async function saveFiscalSettings(companyId, raw, { keepGeneral = false } = {}) {
  const config = normalizeConfig(raw || {});
  return tx(async (db) => {
    if (keepGeneral) {
      config.general = (await getFiscalSettings(companyId, db)).config.general;
    }
    await ensureCompanySettings(db, companyId);
    await db.run(
      "UPDATE company_settings SET fiscal_json = ?, updated_at = CURRENT_TIMESTAMP WHERE company_id = ?",
      [JSON.stringify(config), companyId],
    );
    return getFiscalSettings(companyId, db);
  });
}
