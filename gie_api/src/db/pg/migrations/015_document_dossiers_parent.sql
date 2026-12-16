ALTER TABLE document_dossiers
  ADD COLUMN IF NOT EXISTS parent_id INTEGER REFERENCES document_dossiers (id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_document_dossiers_parent
  ON document_dossiers (parent_id);

CREATE UNIQUE INDEX IF NOT EXISTS idx_document_dossiers_sibling
  ON document_dossiers (company_id, COALESCE(parent_id, 0), lower(nom));
