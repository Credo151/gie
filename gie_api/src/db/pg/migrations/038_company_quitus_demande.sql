-- Dernier état connu de la demande d'approbation envoyée à Quitus (JSON : etat, message, date),
-- affiché sur la fiche entreprise du super-admin.

ALTER TABLE companies ADD COLUMN IF NOT EXISTS quitus_demande_json TEXT;
