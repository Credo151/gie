-- Origine d'un module activé : 'quitus' quand il a été ajouté via une demande approuvée sur Quitus.

ALTER TABLE company_modules ADD COLUMN IF NOT EXISTS source TEXT;
ALTER TABLE company_modules ADD COLUMN IF NOT EXISTS granted_at TEXT;
