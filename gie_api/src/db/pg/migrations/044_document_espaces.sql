ALTER TABLE document_dossiers
  ADD COLUMN IF NOT EXISTS espace TEXT NOT NULL DEFAULT 'rh';

DROP INDEX IF EXISTS idx_document_dossiers_sibling;

CREATE UNIQUE INDEX IF NOT EXISTS idx_document_dossiers_sibling
  ON document_dossiers (company_id, espace, COALESCE(parent_id, 0), lower(nom));

-- Les dossiers Contrats quittent les documents RH.
WITH RECURSIVE arbre AS (
  SELECT id
  FROM document_dossiers
  WHERE parent_id IS NULL AND lower(nom) = 'contrats'
  UNION ALL
  SELECT enfant.id
  FROM document_dossiers enfant
  JOIN arbre parent ON enfant.parent_id = parent.id
)
UPDATE document_dossiers
SET espace = 'administrations', updated_at = CURRENT_TIMESTAMP
WHERE id IN (SELECT id FROM arbre);

INSERT INTO document_dossiers (company_id, nom, parent_id, espace)
SELECT DISTINCT archives.company_id, 'Archives', NULL::integer, 'administrations'
FROM document_dossiers archives
JOIN document_dossiers contrats
  ON contrats.company_id = archives.company_id
 AND contrats.parent_id = archives.id
 AND lower(contrats.nom) = 'contrats'
WHERE archives.parent_id IS NULL
  AND lower(archives.nom) = 'archives'
  AND NOT EXISTS (
    SELECT 1
    FROM document_dossiers existant
    WHERE existant.company_id = archives.company_id
      AND existant.parent_id IS NULL
      AND existant.espace = 'administrations'
      AND lower(existant.nom) = 'archives'
  );

UPDATE document_dossiers AS contrats
SET
  espace = 'administrations',
  parent_id = archives_admin.id,
  updated_at = CURRENT_TIMESTAMP
FROM document_dossiers AS archives_rh
JOIN document_dossiers AS archives_admin
  ON archives_admin.company_id = archives_rh.company_id
 AND archives_admin.parent_id IS NULL
 AND archives_admin.espace = 'administrations'
 AND lower(archives_admin.nom) = 'archives'
WHERE archives_rh.parent_id IS NULL
  AND lower(archives_rh.nom) = 'archives'
  AND contrats.company_id = archives_rh.company_id
  AND contrats.parent_id = archives_rh.id
  AND lower(contrats.nom) = 'contrats';

WITH RECURSIVE arbre AS (
  SELECT id
  FROM document_dossiers
  WHERE espace = 'administrations'
  UNION ALL
  SELECT enfant.id
  FROM document_dossiers enfant
  JOIN arbre parent ON enfant.parent_id = parent.id
)
UPDATE document_dossiers
SET espace = 'administrations', updated_at = CURRENT_TIMESTAMP
WHERE id IN (SELECT id FROM arbre)
  AND espace <> 'administrations';
