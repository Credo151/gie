-- Quota d'employés (porté par le siège ou l'entreprise autonome, NULL = illimité)
-- et pic mensuel d'employés facturables par groupe.

ALTER TABLE companies ADD COLUMN IF NOT EXISTS employee_quota INTEGER;

CREATE TABLE IF NOT EXISTS employee_headcount_peaks (
  root_company_id INTEGER NOT NULL REFERENCES companies (id),
  period TEXT NOT NULL,
  peak_count INTEGER NOT NULL DEFAULT 0,
  last_count INTEGER NOT NULL DEFAULT 0,
  peak_at TEXT,
  updated_at TIMESTAMP(0) DEFAULT (now() AT TIME ZONE 'utc'),
  PRIMARY KEY (root_company_id, period)
);
