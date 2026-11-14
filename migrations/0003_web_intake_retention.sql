ALTER TABLE inquiries ADD COLUMN submission_id TEXT;
CREATE UNIQUE INDEX idx_inquiries_submission ON inquiries (submission_id) WHERE submission_id IS NOT NULL;
ALTER TABLE inquiries ADD COLUMN privacy_notice_version TEXT;
ALTER TABLE inquiries ADD COLUMN analytics_consent_at TEXT;
ALTER TABLE inquiries ADD COLUMN closed_at TEXT;
UPDATE inquiries SET closed_at = updated_at WHERE status = 'odmitnuto';
CREATE TRIGGER inquiries_closed_at AFTER UPDATE OF status ON inquiries
WHEN NEW.status != OLD.status
BEGIN
  UPDATE inquiries SET closed_at = CASE WHEN NEW.status = 'odmitnuto' THEN datetime('now') ELSE NULL END WHERE id = NEW.id;
END;
CREATE INDEX idx_inquiries_retention ON inquiries (status, closed_at);
