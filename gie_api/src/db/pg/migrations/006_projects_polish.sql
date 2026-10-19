-- Affinage module projets : membres, verrou, colonnes, métadonnées tâches

ALTER TABLE projects ADD COLUMN IF NOT EXISTS members_json TEXT;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS locked INTEGER NOT NULL DEFAULT 0;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS column_titles_json TEXT;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS archived_columns_json TEXT;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS next_session_at TEXT;

ALTER TABLE project_tasks ADD COLUMN IF NOT EXISTS tags_json TEXT;
ALTER TABLE project_tasks ADD COLUMN IF NOT EXISTS checklist_json TEXT;
ALTER TABLE project_tasks ADD COLUMN IF NOT EXISTS attachment_json TEXT;
