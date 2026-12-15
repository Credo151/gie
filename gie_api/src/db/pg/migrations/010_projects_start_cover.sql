-- Date de début + cover personnalisé (URL / data-URL)
ALTER TABLE projects ADD COLUMN IF NOT EXISTS start_date TEXT;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS cover_url TEXT;
