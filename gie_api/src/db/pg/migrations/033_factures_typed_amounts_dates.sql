-- Factures : dates ISO normalisées, date d'échéance et montants numériques typés.
ALTER TABLE factures ADD COLUMN IF NOT EXISTS date_iso TEXT;
ALTER TABLE factures ADD COLUMN IF NOT EXISTS date_echeance TEXT;
ALTER TABLE factures ADD COLUMN IF NOT EXISTS montant_ht DOUBLE PRECISION NOT NULL DEFAULT 0;
ALTER TABLE factures ADD COLUMN IF NOT EXISTS montant_tva DOUBLE PRECISION NOT NULL DEFAULT 0;
ALTER TABLE factures ADD COLUMN IF NOT EXISTS montant_ttc DOUBLE PRECISION NOT NULL DEFAULT 0;
ALTER TABLE factures ADD COLUMN IF NOT EXISTS rabais_montant DOUBLE PRECISION NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_factures_company_date_iso
  ON factures (company_id, date_iso);
CREATE INDEX IF NOT EXISTS idx_factures_company_echeance
  ON factures (company_id, date_echeance);

-- Lignes de facture : quantités, prix unitaires, taux et montants HT typés + métadonnées de taxe.
ALTER TABLE facture_lignes ADD COLUMN IF NOT EXISTS quantite_num DOUBLE PRECISION NOT NULL DEFAULT 0;
ALTER TABLE facture_lignes ADD COLUMN IF NOT EXISTS prix_unitaire_num DOUBLE PRECISION NOT NULL DEFAULT 0;
ALTER TABLE facture_lignes ADD COLUMN IF NOT EXISTS tva_taux DOUBLE PRECISION NOT NULL DEFAULT 18;
ALTER TABLE facture_lignes ADD COLUMN IF NOT EXISTS montant_ht DOUBLE PRECISION NOT NULL DEFAULT 0;
ALTER TABLE facture_lignes ADD COLUMN IF NOT EXISTS tax_id TEXT;
ALTER TABLE facture_lignes ADD COLUMN IF NOT EXISTS tax_nom TEXT;

-- Reprise des lignes existantes.
WITH parsed_lines AS (
  SELECT
    id,
    CASE
      WHEN regexp_replace(replace(coalesce(quantite, ''), ',', '.'), '\s+', '', 'g') ~ '^-?\d+(\.\d+)?$'
        THEN regexp_replace(replace(coalesce(quantite, ''), ',', '.'), '\s+', '', 'g')::DOUBLE PRECISION
      ELSE 0::DOUBLE PRECISION
    END AS q,
    CASE
      WHEN regexp_replace(replace(coalesce(prix_unitaire, ''), ',', '.'), '\s+', '', 'g') ~ '^-?\d+(\.\d+)?$'
        THEN regexp_replace(replace(coalesce(prix_unitaire, ''), ',', '.'), '\s+', '', 'g')::DOUBLE PRECISION
      ELSE 0::DOUBLE PRECISION
    END AS pu,
    CASE
      WHEN regexp_replace(replace(coalesce(tva, ''), ',', '.'), '\s+', '', 'g') ~ '^-?\d+(\.\d+)?$'
        THEN regexp_replace(replace(coalesce(tva, ''), ',', '.'), '\s+', '', 'g')::DOUBLE PRECISION
      ELSE 18::DOUBLE PRECISION
    END AS taux
  FROM facture_lignes
)
UPDATE facture_lignes fl
SET
  quantite_num = pl.q,
  prix_unitaire_num = pl.pu,
  tva_taux = pl.taux,
  montant_ht = ROUND((pl.q * pl.pu)::NUMERIC, 2)::DOUBLE PRECISION
FROM parsed_lines pl
WHERE fl.id = pl.id
  AND fl.quantite_num = 0
  AND fl.prix_unitaire_num = 0
  AND (coalesce(fl.quantite, '') <> '' OR coalesce(fl.prix_unitaire, '') <> '');

-- Reprise des dates (ISO AAAA-MM-JJ ou JJ-MM-AAAA / JJ/MM/AAAA) et de l'échéance.
WITH parsed_dates AS (
  SELECT
    id,
    CASE
      WHEN trim(coalesce(date, '')) ~ '^\d{4}-\d{1,2}-\d{1,2}' THEN
        lpad(substring(trim(date) from '^(\d{4})'), 4, '0') || '-' ||
        lpad(substring(trim(date) from '^\d{4}-(\d{1,2})'), 2, '0') || '-' ||
        lpad(substring(trim(date) from '^\d{4}-\d{1,2}-(\d{1,2})'), 2, '0')
      WHEN trim(coalesce(date, '')) ~ '^\d{1,2}[-/.]\d{1,2}[-/.]\d{4}$' THEN
        substring(trim(date) from '(\d{4})$') || '-' ||
        lpad(substring(trim(date) from '^\d{1,2}[-/.](\d{1,2})[-/.]\d{4}$'), 2, '0') || '-' ||
        lpad(substring(trim(date) from '^(\d{1,2})'), 2, '0')
      ELSE NULL
    END AS iso,
    COALESCE(
      NULLIF(substring(coalesce(paiement_json, '') from '"conditionDelai"\s*:\s*"[^"]*?(\d+)'), '')::INTEGER,
      0
    ) AS delai_jours
  FROM factures
  WHERE date_iso IS NULL
)
UPDATE factures f
SET
  date_iso = pd.iso,
  date_echeance = COALESCE(
    f.date_echeance,
    CASE
      WHEN pd.iso IS NOT NULL
        AND pd.iso ~ '^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$'
        AND to_char(to_date(pd.iso, 'YYYY-MM-DD'), 'YYYY-MM-DD') = pd.iso
      THEN to_char(to_date(pd.iso, 'YYYY-MM-DD') + pd.delai_jours, 'YYYY-MM-DD')
      ELSE pd.iso
    END
  )
FROM parsed_dates pd
WHERE f.id = pd.id AND pd.iso IS NOT NULL;

-- Reprise des montants HT / TVA / rabais / TTC sur les factures existantes.
WITH line_sums AS (
  SELECT
    facture_id,
    COUNT(*) AS nb_lignes,
    COALESCE(SUM(quantite_num * prix_unitaire_num), 0)::DOUBLE PRECISION AS sum_ht,
    COALESCE(SUM(quantite_num * prix_unitaire_num * (tva_taux / 100.0)), 0)::DOUBLE PRECISION AS sum_tva
  FROM facture_lignes
  GROUP BY facture_id
),
parsed_factures AS (
  SELECT
    f.id,
    COALESCE(ls.nb_lignes, 0) AS nb_lignes,
    COALESCE(ls.sum_ht, 0) AS sum_ht,
    COALESCE(ls.sum_tva, 0) AS sum_tva,
    CASE
      WHEN regexp_replace(replace(coalesce(f.rabais_fcfa, ''), ',', '.'), '[^\d.-]', '', 'g') ~ '^-?\d+(\.\d+)?$'
        THEN regexp_replace(replace(coalesce(f.rabais_fcfa, ''), ',', '.'), '[^\d.-]', '', 'g')::DOUBLE PRECISION
      ELSE 0::DOUBLE PRECISION
    END AS rabais_val,
    CASE
      WHEN regexp_replace(replace(coalesce(f.total, ''), ',', '.'), '[^\d.-]', '', 'g') ~ '^-?\d+(\.\d+)?$'
        THEN regexp_replace(replace(coalesce(f.total, ''), ',', '.'), '[^\d.-]', '', 'g')::DOUBLE PRECISION
      ELSE 0::DOUBLE PRECISION
    END AS total_val
  FROM factures f
  LEFT JOIN line_sums ls ON ls.facture_id = f.id
  WHERE f.montant_ttc = 0 AND f.montant_ht = 0
)
UPDATE factures f
SET
  rabais_montant = ROUND(GREATEST(0, pf.rabais_val)::NUMERIC, 2)::DOUBLE PRECISION,
  montant_ht = CASE
    WHEN pf.nb_lignes > 0 THEN ROUND(pf.sum_ht::NUMERIC, 2)::DOUBLE PRECISION
    ELSE ROUND(GREATEST(0, pf.total_val)::NUMERIC, 2)::DOUBLE PRECISION
  END,
  montant_tva = CASE
    WHEN pf.nb_lignes > 0 THEN ROUND(pf.sum_tva::NUMERIC, 2)::DOUBLE PRECISION
    ELSE 0::DOUBLE PRECISION
  END,
  montant_ttc = CASE
    WHEN pf.nb_lignes > 0 THEN ROUND(GREATEST(0, pf.sum_ht + pf.sum_tva - GREATEST(0, pf.rabais_val))::NUMERIC, 2)::DOUBLE PRECISION
    ELSE ROUND(GREATEST(0, pf.total_val)::NUMERIC, 2)::DOUBLE PRECISION
  END
FROM parsed_factures pf
WHERE f.id = pf.id
  AND (pf.nb_lignes > 0 OR pf.total_val > 0 OR pf.rabais_val > 0);
