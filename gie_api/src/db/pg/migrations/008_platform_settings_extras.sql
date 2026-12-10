-- Extras de configuration plateforme (identité, locale, ops, sécurité)
ALTER TABLE platform_settings ADD COLUMN IF NOT EXISTS settings_json TEXT;
