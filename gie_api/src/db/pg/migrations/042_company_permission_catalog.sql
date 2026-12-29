-- Actions retenues dans le dictionnaire de permissions d'une entreprise.
-- Absence de ligne : toutes les actions du catalogue restent disponibles.

CREATE TABLE IF NOT EXISTS company_permission_catalog (
  company_id INTEGER PRIMARY KEY REFERENCES companies (id) ON DELETE CASCADE,
  catalog_json TEXT NOT NULL DEFAULT '{}',
  updated_at TIMESTAMP(0) DEFAULT (now() AT TIME ZONE 'utc')
);
