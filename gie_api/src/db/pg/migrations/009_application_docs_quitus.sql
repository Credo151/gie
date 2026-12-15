-- Alignement SQLite → Postgres : docs KYC + lien Quitus sur les demandes
ALTER TABLE company_applications ADD COLUMN IF NOT EXISTS quitus_societe_id TEXT;
ALTER TABLE company_applications ADD COLUMN IF NOT EXISTS documents_json TEXT;

ALTER TABLE company_settings ADD COLUMN IF NOT EXISTS documents_json TEXT;
