-- Types hors quota imputables sur le congé annuel, au choix de chaque demande (ex. Permission).

ALTER TABLE leave_types
  ADD COLUMN IF NOT EXISTS deductible_from_annual INTEGER NOT NULL DEFAULT 0;

UPDATE leave_types
   SET annual_days = NULL, carry_over_max = 0, deductible_from_annual = 1
 WHERE lower(trim(label)) = 'permission';
