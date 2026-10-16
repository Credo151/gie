-- Configuration fiscale par entreprise (taxes, cotisations de paie, mentions) et
-- détail des cotisations figé sur chaque bulletin.
ALTER TABLE company_settings ADD COLUMN fiscal_json TEXT;
ALTER TABLE bulletins_paie ADD COLUMN details_json TEXT;
