CREATE TABLE rooms (
  code TEXT PRIMARY KEY NOT NULL,
  generation TEXT NOT NULL,
  revision INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  payload TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX rooms_expiration ON rooms (expires_at);
