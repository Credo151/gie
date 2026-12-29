-- Couleurs choisies par l'entreprise (JSON : plateforme, documents), Paramètres › Apparence.

ALTER TABLE company_settings ADD COLUMN IF NOT EXISTS appearance_json TEXT;
