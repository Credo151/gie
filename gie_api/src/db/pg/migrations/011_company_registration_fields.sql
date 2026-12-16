-- Champs d'inscription recopiés sur la fiche entreprise.
ALTER TABLE company_settings ADD COLUMN IF NOT EXISTS website TEXT;
ALTER TABLE company_settings ADD COLUMN IF NOT EXISTS employee_count TEXT;
ALTER TABLE company_settings ADD COLUMN IF NOT EXISTS tax_id TEXT;
ALTER TABLE company_settings ADD COLUMN IF NOT EXISTS contact_role TEXT;
ALTER TABLE company_settings ADD COLUMN IF NOT EXISTS message TEXT;
ALTER TABLE company_settings ADD COLUMN IF NOT EXISTS company_phone TEXT;
