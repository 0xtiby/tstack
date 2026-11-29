CREATE TABLE email_captures (
  email TEXT NOT NULL,
  source TEXT NOT NULL,
  consent_version TEXT NOT NULL,
  purpose TEXT NOT NULL,
  consent_text TEXT NOT NULL,
  captured_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  verified INTEGER NOT NULL DEFAULT 0 CHECK (verified = 0),
  PRIMARY KEY (email, source, consent_version)
);

-- One bounded row, shared across isolates/restarts. No IP or fingerprint storage.
CREATE TABLE email_capture_quota (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  window_start INTEGER NOT NULL,
  attempts INTEGER NOT NULL
);
