-- Société Quitus supprimée côté Quitus : l'entreprise GIE reste active, sans offre Quitus,
-- et n'est plus renvoyée automatiquement à Quitus tant que le siège ne la réactive pas.

ALTER TABLE companies ADD COLUMN IF NOT EXISTS quitus_archived_at TEXT;
