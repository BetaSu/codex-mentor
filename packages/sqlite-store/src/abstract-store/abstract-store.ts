import type { DatabaseSync, SQLInputValue, SQLOutputValue } from "node:sqlite";
import type { RawLogFileRecord } from "../raw-store/raw-log-store.js";

export type AbstractEventType =
  | "message"
  | "invocation"
  | "usage"
  | "state"
  | "artifact"
  | "unknown";

export interface AbstractSessionRecord {
  id: string;
  source_key: string;
  source_file_id: number;
  source_start_line_number: number;
  source_end_line_number: number;
  session_id: string;
  pwd: string | null;
  started_at: string | null;
  ended_at: string | null;
  related_session_id: string | null;
  relationship: string;
  agent_role: string | null;
  payload_json: string;
  updated_at: string;
}

export interface AbstractEventRecord {
  id: string;
  source_key: string;
  source_file_id: number;
  source_line_number: number;
  session_id: string;
  timestamp: string | null;
  type: AbstractEventType;
  turn_id: string;
  call_id: string | null;
  payload_json: string;
  version: number;
  updated_at: string;
}

export interface AbstractTurnRecord {
  id: string;
  first_seen_at: string | null;
  last_seen_at: string | null;
  updated_at: string;
}

export interface AdvanceProjectionCursorInput {
  fileId: number;
  lastProjectedLineNumber: number;
  headerEndLineNumber: number | null;
  activeTurnId: string | null;
  updatedAt: string;
}

function asRecord<T>(row: Record<string, SQLOutputValue> | undefined): T {
  if (!row) {
    throw new Error("Expected SQLite row to exist");
  }

  return row as unknown as T;
}

function asNamedParameters(
  value: Record<string, unknown>,
): Record<string, SQLInputValue> {
  return value as Record<string, SQLInputValue>;
}

function assertNoAbstractEventIdCollision(
  db: DatabaseSync,
  record: Omit<AbstractEventRecord, "version">,
) {
  const existing = db
    .prepare("SELECT id, source_key FROM abstract_events WHERE id = ?")
    .get(record.id) as
    | { id: string; source_key: string }
    | undefined;

  if (!existing || existing.source_key === record.source_key) {
    return;
  }

  throw new Error(
    `Short event id collision for ${record.id}: ${existing.source_key} conflicts with ${record.source_key}`,
  );
}

export function upsertAbstractSession(
  db: DatabaseSync,
  record: Omit<AbstractSessionRecord, never>,
): AbstractSessionRecord {
  db.prepare(
    `
      INSERT INTO abstract_sessions (
        id,
        source_key,
        source_file_id,
        source_start_line_number,
        source_end_line_number,
        session_id,
        pwd,
        started_at,
        ended_at,
        related_session_id,
        relationship,
        agent_role,
        payload_json,
        updated_at
      )
      VALUES (
        $id,
        $source_key,
        $source_file_id,
        $source_start_line_number,
        $source_end_line_number,
        $session_id,
        $pwd,
        $started_at,
        $ended_at,
        $related_session_id,
        $relationship,
        $agent_role,
        $payload_json,
        $updated_at
      )
      ON CONFLICT(source_key) DO UPDATE SET
        id = excluded.id,
        source_file_id = excluded.source_file_id,
        source_start_line_number = excluded.source_start_line_number,
        source_end_line_number = excluded.source_end_line_number,
        session_id = excluded.session_id,
        pwd = excluded.pwd,
        started_at = excluded.started_at,
        ended_at = excluded.ended_at,
        related_session_id = excluded.related_session_id,
        relationship = excluded.relationship,
        agent_role = excluded.agent_role,
        payload_json = excluded.payload_json,
        updated_at = excluded.updated_at
    `,
  ).run(asNamedParameters(record as unknown as Record<string, unknown>));

  return asRecord<AbstractSessionRecord>(
    db
      .prepare("SELECT * FROM abstract_sessions WHERE source_key = ?")
      .get(record.source_key) as Record<string, SQLOutputValue> | undefined,
  );
}

export function upsertAbstractEvent(
  db: DatabaseSync,
  record: Omit<AbstractEventRecord, "version">,
): AbstractEventRecord {
  assertNoAbstractEventIdCollision(db, record);

  db.prepare(
    `
      INSERT INTO abstract_events (
        id,
        source_key,
        source_file_id,
        source_line_number,
        session_id,
        timestamp,
        type,
        turn_id,
        call_id,
        payload_json,
        version,
        updated_at
      )
      VALUES (
        $id,
        $source_key,
        $source_file_id,
        $source_line_number,
        $session_id,
        $timestamp,
        $type,
        $turn_id,
        $call_id,
        $payload_json,
        1,
        $updated_at
      )
      ON CONFLICT(source_key) DO UPDATE SET
        id = excluded.id,
        source_file_id = excluded.source_file_id,
        source_line_number = excluded.source_line_number,
        session_id = excluded.session_id,
        timestamp = excluded.timestamp,
        type = excluded.type,
        turn_id = excluded.turn_id,
        call_id = excluded.call_id,
        payload_json = excluded.payload_json,
        version = abstract_events.version + 1,
        updated_at = excluded.updated_at
    `,
  ).run(asNamedParameters(record as unknown as Record<string, unknown>));

  return asRecord<AbstractEventRecord>(
    db
      .prepare("SELECT * FROM abstract_events WHERE source_key = ?")
      .get(record.source_key) as Record<string, SQLOutputValue> | undefined,
  );
}

export function upsertAbstractTurn(
  db: DatabaseSync,
  record: AbstractTurnRecord,
): AbstractTurnRecord {
  db.prepare(
    `
      INSERT INTO abstract_turns (
        id,
        first_seen_at,
        last_seen_at,
        updated_at
      )
      VALUES (
        $id,
        $first_seen_at,
        $last_seen_at,
        $updated_at
      )
      ON CONFLICT(id) DO UPDATE SET
        first_seen_at = COALESCE(abstract_turns.first_seen_at, excluded.first_seen_at),
        last_seen_at = CASE
          WHEN abstract_turns.last_seen_at IS NULL THEN excluded.last_seen_at
          WHEN excluded.last_seen_at IS NULL THEN abstract_turns.last_seen_at
          WHEN excluded.last_seen_at > abstract_turns.last_seen_at THEN excluded.last_seen_at
          ELSE abstract_turns.last_seen_at
        END,
        updated_at = excluded.updated_at
    `,
  ).run(asNamedParameters(record as unknown as Record<string, unknown>));

  return asRecord<AbstractTurnRecord>(
    db
      .prepare("SELECT * FROM abstract_turns WHERE id = ?")
      .get(record.id) as Record<string, SQLOutputValue> | undefined,
  );
}

export function advanceProjectionCursor(
  db: DatabaseSync,
  input: AdvanceProjectionCursorInput,
): RawLogFileRecord {
  db.prepare(
    `
      UPDATE raw_log_files
      SET
        last_projected_line_number = $lastProjectedLineNumber,
        header_end_line_number = $headerEndLineNumber,
        active_turn_id = $activeTurnId,
        updated_at = $updatedAt
      WHERE id = $fileId
    `,
  ).run(asNamedParameters(input as unknown as Record<string, unknown>));

  return asRecord<RawLogFileRecord>(
    db
      .prepare("SELECT * FROM raw_log_files WHERE id = ?")
      .get(input.fileId) as Record<string, SQLOutputValue> | undefined,
  );
}

export function findAbstractEventsByCallId(
  db: DatabaseSync,
  sourceFileId: number,
  callId: string,
): AbstractEventRecord[] {
  return db
    .prepare(
      `
        SELECT *
        FROM abstract_events
        WHERE
          source_file_id = ?
          AND call_id = ?
        ORDER BY source_line_number ASC
      `,
    )
    .all(sourceFileId, callId) as unknown as AbstractEventRecord[];
}
