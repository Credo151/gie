import { one, tx } from "../db/client.js";
import { ensureCompanySettings } from "./companySettingsService.js";

/*
 * Apparence d'une entreprise (Paramètres › Apparence), visible par tous ses utilisateurs :
 * couleur de la plateforme et couleur des documents (bulletins, factures).
 * null = couleurs d'origine. Stockée en JSON dans company_settings.appearance_json.
 */

function normalizeColor(value, label) {
  if (value === undefined || value === null || value === "") return null;
  const color = String(value).trim().toLowerCase();
  if (!/^#[0-9a-f]{6}$/.test(color)) {
    const err = new Error(`${label} : couleur au format #RRGGBB attendue`);
    err.status = 400;
    throw err;
  }
  return color;
}

function normalizeAppearance(raw) {
  return {
    plateforme: normalizeColor(raw?.plateforme, "Plateforme"),
    documents: normalizeColor(raw?.documents, "Documents"),
  };
}

/** @returns {Promise<{ plateforme: string|null, documents: string|null }>} */
export async function getAppearance(companyId) {
  const row = await one("SELECT appearance_json FROM company_settings WHERE company_id = ?", [companyId]);
  try {
    return normalizeAppearance(JSON.parse(row?.appearance_json || "{}"));
  } catch {
    return normalizeAppearance({});
  }
}

export async function saveAppearance(companyId, raw) {
  const appearance = normalizeAppearance(raw);
  await tx(async (db) => {
    await ensureCompanySettings(db, companyId);
    await db.run(
      "UPDATE company_settings SET appearance_json = ?, updated_at = CURRENT_TIMESTAMP WHERE company_id = ?",
      [JSON.stringify(appearance), companyId],
    );
  });
  return appearance;
}
