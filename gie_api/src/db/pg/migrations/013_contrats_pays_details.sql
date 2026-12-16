-- Pays du droit applicable et précisions selon le type de contrat

ALTER TABLE contrats ADD COLUMN IF NOT EXISTS pays TEXT;
ALTER TABLE contrats ADD COLUMN IF NOT EXISTS details TEXT;
