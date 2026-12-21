ALTER TABLE rifzki_status.services ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
ALTER TABLE rifzki_status.services ADD CONSTRAINT status_deleted_service_inactive CHECK (deleted_at IS NULL OR (NOT enabled AND NOT is_public));
