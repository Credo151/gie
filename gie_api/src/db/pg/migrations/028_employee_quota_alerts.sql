-- Alertes de quota déjà envoyées (une par niveau et par mois) et demandes d'offre (une par jour).
-- period : AAAA-MM pour les alertes, AAAA-MM-JJ pour level = 'upgrade_request'.

CREATE TABLE IF NOT EXISTS employee_quota_alerts (
  root_company_id INTEGER NOT NULL REFERENCES companies (id),
  period TEXT NOT NULL,
  level TEXT NOT NULL,
  sent_at TEXT,
  PRIMARY KEY (root_company_id, period, level)
);
