CREATE TABLE IF NOT EXISTS reminder_deliveries (
  day TEXT NOT NULL,
  recipient TEXT NOT NULL,
  lease_until INTEGER NOT NULL,
  sent_at TEXT,
  PRIMARY KEY (day, recipient)
);
CREATE INDEX IF NOT EXISTS idx_inquiries_next_action ON inquiries (status, next_action_at);
