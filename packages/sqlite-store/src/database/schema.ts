export const SQLITE_SCHEMA = `
CREATE TABLE IF NOT EXISTS raw_log_files (
  id INTEGER PRIMARY KEY,
  absolute_path TEXT NOT NULL UNIQUE,
  relative_path TEXT NOT NULL,
  file_name TEXT NOT NULL,
  directory_year TEXT NOT NULL,
  directory_month TEXT NOT NULL,
  directory_day TEXT NOT NULL,
  source_file_key TEXT NOT NULL UNIQUE,
  last_ingested_line_number INTEGER NOT NULL DEFAULT 0,
  last_projected_line_number INTEGER NOT NULL DEFAULT 0,
  header_end_line_number INTEGER,
  active_turn_id TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  last_seen_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS raw_log_lines (
  id INTEGER PRIMARY KEY,
  file_id INTEGER NOT NULL REFERENCES raw_log_files(id),
  line_number INTEGER NOT NULL,
  raw_text TEXT NOT NULL,
  content_hash TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE(file_id, line_number)
);

CREATE TABLE IF NOT EXISTS abstract_sessions (
  id TEXT PRIMARY KEY,
  source_key TEXT NOT NULL UNIQUE,
  source_file_id INTEGER NOT NULL REFERENCES raw_log_files(id),
  source_start_line_number INTEGER NOT NULL,
  source_end_line_number INTEGER NOT NULL,
  session_id TEXT NOT NULL,
  pwd TEXT,
  started_at TEXT,
  ended_at TEXT,
  related_session_id TEXT,
  relationship TEXT NOT NULL,
  agent_role TEXT,
  payload_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS abstract_events (
  id TEXT PRIMARY KEY,
  source_key TEXT NOT NULL UNIQUE,
  source_file_id INTEGER NOT NULL REFERENCES raw_log_files(id),
  source_line_number INTEGER NOT NULL,
  session_id TEXT NOT NULL,
  timestamp TEXT,
  type TEXT NOT NULL,
  turn_id TEXT NOT NULL,
  call_id TEXT,
  payload_json TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS abstract_turns (
  id TEXT PRIMARY KEY,
  first_seen_at TEXT,
  last_seen_at TEXT,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS raw_log_lines_file_line_idx
  ON raw_log_lines(file_id, line_number);

CREATE INDEX IF NOT EXISTS abstract_events_call_id_idx
  ON abstract_events(source_file_id, call_id);
`;
