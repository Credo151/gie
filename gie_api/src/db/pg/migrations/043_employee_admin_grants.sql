-- Droits d'administration accordés à un compte employé, en plus de Mon espace.
ALTER TABLE users ADD COLUMN IF NOT EXISTS employee_permissions_json TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS employee_actions_json TEXT;
