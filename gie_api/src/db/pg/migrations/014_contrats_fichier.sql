-- PDF archivé d'un contrat (lien vers document_fichiers)

ALTER TABLE contrats ADD COLUMN IF NOT EXISTS fichier_id INTEGER;
ALTER TABLE contrats ADD COLUMN IF NOT EXISTS fichier_nom TEXT;
