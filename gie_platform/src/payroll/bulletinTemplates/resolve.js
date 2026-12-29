import {
  DEFAULT_BULLETIN_TEMPLATE_ID,
  getBulletinTemplateById,
  getCountryBulletinTemplateId,
  isValidBulletinTemplateId,
} from "./definitions";

/**
 * Résout le modèle de fiche :
 * 1. modèle dédié au pays (jamais les champs d'un autre pays)
 * 2. sinon modèle explicite (config filiale / snapshot bulletin)
 * 3. sinon modèle générique
 *
 * @param {{ bulletinTemplateId?: string, pays?: string } | null | undefined} source
 */
export function resolveBulletinTemplateId(source) {
  const byCountry = getCountryBulletinTemplateId(source?.pays);
  if (byCountry) return byCountry;
  const explicit = source?.bulletinTemplateId;
  return isValidBulletinTemplateId(explicit) ? explicit : DEFAULT_BULLETIN_TEMPLATE_ID;
}

/**
 * @param {{
 *   bulletin?: object,
 *   fiscalConfig?: object,
 *   entreprise?: object | null,
 * } | null | undefined} opts
 */
export function resolveBulletinTemplate(opts = {}) {
  const bulletin = opts.bulletin || {};
  const general = opts.fiscalConfig?.general || {};
  const snapshot = bulletin.fiscalSnapshot || {};

  return getBulletinTemplateById(
    resolveBulletinTemplateId({
      bulletinTemplateId:
        bulletin.bulletinTemplateId || snapshot.bulletinTemplateId || general.bulletinTemplateId,
      pays: snapshot.pays || general.pays || bulletin.pays || opts.entreprise?.country,
    }),
  );
}
