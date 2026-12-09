import {
  DEFAULT_BULLETIN_TEMPLATE_ID,
  getBulletinTemplateById,
  getDefaultBulletinTemplateIdForPays,
  isValidBulletinTemplateId,
} from "./definitions";

/**
 * Résout le modèle de fiche :
 * 1. override explicite (config filiale / snapshot bulletin)
 * 2. sinon template du pays
 * 3. sinon OHADA générique
 *
 * @param {{ bulletinTemplateId?: string, pays?: string } | null | undefined} source
 */
export function resolveBulletinTemplateId(source) {
  const override = source?.bulletinTemplateId;
  if (isValidBulletinTemplateId(override)) return override;
  return getDefaultBulletinTemplateIdForPays(source?.pays);
}

/**
 * @param {{
 *   bulletin?: object,
 *   fiscalConfig?: object,
 * } | null | undefined} opts
 */
export function resolveBulletinTemplate(opts = {}) {
  const bulletin = opts.bulletin || {};
  const fiscal = opts.fiscalConfig || {};
  const general = fiscal.general || {};
  const snapshot = bulletin.fiscalSnapshot || {};

  const id = resolveBulletinTemplateId({
    bulletinTemplateId:
      bulletin.bulletinTemplateId ||
      snapshot.bulletinTemplateId ||
      general.bulletinTemplateId,
    pays: snapshot.pays || general.pays || bulletin.pays,
  });

  return getBulletinTemplateById(id || DEFAULT_BULLETIN_TEMPLATE_ID);
}
