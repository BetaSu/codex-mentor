import type { DatabaseSync, SQLInputValue, SQLOutputValue } from "node:sqlite";

export type RawLogFileStatus = "active" | "anomaly";

export interface RawLogFileRecord {
  id: number;
  absolute_path: string;
  relative_path: string;
  file_name: string;
  directory_year: string;
  directory_month: string;
  directory_day: string;
  source_file_key: string;
  last_ingested_line_number: number;
  last_projected_line_number: number;
  header_end_line_number: number | null;
  active_turn_id: string | null;
  status: RawLogFileStatus;
  last_seen_at: string;
  created_at: string;
  updated_at: string;
}

export interface RawLogLineRecord {
  id: number;
  file_id: number;
  line_number: number;
  raw_text: string;
  content_hash: string;
  created_at: string;
}

export interface UpsertRawLogFileInput {
  absolutePath: string;
  relativePath: string;
  fileName: string;
  directoryYear: string;
  directoryMonth: string;
  directoryDay: string;
  sourceFileKey: string;
  seenAt: string;
}

export interface RawLogLineInput {
  lineNumber: number;
  rawText: string;
  contentHash: string;
  createdAt: string;
}

export interface InsertRawLogLinesResult {
  firstInsertedLine: number | null;
  lastInsertedLine: number | null;
  insertedCount: number;
  contentMismatchLineNumber: number | null;
}

export interface MarkRawLogFileAnomalyInput {
  fileId: number;
  seenAt: string;
  updatedAt: string;
}

export interface UpdateRawLogFileIngestionStateInput {
  fileId: number;
  lastIngestedLineNumber: number;
  lastSeenAt: string;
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

export function getRawLogFileById(
  db: DatabaseSync,
  fileId: number,
): RawLogFileRecord | null {
  const row = db
    .prepare("SELECT * FROM raw_log_files WHERE id = ?")
    .get(fileId) as Record<string, SQLOutputValue> | undefined;

  return row ? (row as unknown as RawLogFileRecord) : null;
}

export function getRawLogFileBySourceFileKey(
  db: DatabaseSync,
  sourceFileKey: string,
): RawLogFileRecord | null {
  const row = db
    .prepare("SELECT * FROM raw_log_files WHERE source_file_key = ?")
    .get(sourceFileKey) as Record<string, SQLOutputValue> | undefined;

  return row ? (row as unknown as RawLogFileRecord) : null;
}

export function upsertRawLogFile(
  db: DatabaseSync,
  input: UpsertRawLogFileInput,
): RawLogFileRecord {
  db.prepare(
    `
      INSERT INTO raw_log_files (
        absolute_path,
        relative_path,
        file_name,
        directory_year,
        directory_month,
        directory_day,
        source_file_key,
        last_seen_at,
        created_at,
        updated_at
      )
      VALUES (
        $absolutePath,
        $relativePath,
        $fileName,
        $directoryYear,
        $directoryMonth,
        $directoryDay,
        $sourceFileKey,
        $seenAt,
        $seenAt,
        $seenAt
      )
      ON CONFLICT(source_file_key) DO UPDATE SET
        absolute_path = excluded.absolute_path,
        relative_path = excluded.relative_path,
        file_name = excluded.file_name,
        directory_year = excluded.directory_year,
        directory_month = excluded.directory_month,
        directory_day = excluded.directory_day,
        last_seen_at = excluded.last_seen_at,
        updated_at = excluded.updated_at
    `,
  ).run(asNamedParameters(input as unknown as Record<string, unknown>));

  return asRecord<RawLogFileRecord>(
    db
      .prepare("SELECT * FROM raw_log_files WHERE source_file_key = ?")
      .get(input.sourceFileKey) as Record<string, SQLOutputValue> | undefined,
  );
}

export function updateRawLogFileIngestionState(
  db: DatabaseSync,
  input: UpdateRawLogFileIngestionStateInput,
): RawLogFileRecord {
  db.prepare(
    `
      UPDATE raw_log_files
      SET
        last_ingested_line_number = $lastIngestedLineNumber,
        last_seen_at = $lastSeenAt,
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

export function insertRawLogLines(
  db: DatabaseSync,
  input: { fileId: number; lines: RawLogLineInput[] },
): InsertRawLogLinesResult {
  const selectLine = db.prepare(
    "SELECT * FROM raw_log_lines WHERE file_id = ? AND line_number = ?",
  );
  const insertLine = db.prepare(
    `
      INSERT INTO raw_log_lines (
        file_id,
        line_number,
        raw_text,
        content_hash,
        created_at
      )
      VALUES (?, ?, ?, ?, ?)
    `,
  );

  let firstInsertedLine: number | null = null;
  let lastInsertedLine: number | null = null;
  let insertedCount = 0;
  let contentMismatchLineNumber: number | null = null;

  for (const line of input.lines) {
    const existing = selectLine.get(
      input.fileId,
      line.lineNumber,
    ) as Record<string, SQLOutputValue> | undefined;

    if (existing) {
      if (existing.content_hash === line.contentHash) {
        continue;
      }

      contentMismatchLineNumber = line.lineNumber;
      break;
    }

    insertLine.run(
      input.fileId,
      line.lineNumber,
      line.rawText,
      line.contentHash,
      line.createdAt,
    );

    firstInsertedLine ??= line.lineNumber;
    lastInsertedLine = line.lineNumber;
    insertedCount += 1;
  }

  return {
    firstInsertedLine,
    lastInsertedLine,
    insertedCount,
    contentMismatchLineNumber,
  };
}

export function markRawLogFileAnomaly(
  db: DatabaseSync,
  input: MarkRawLogFileAnomalyInput,
): RawLogFileRecord {
  db.prepare(
    `
      UPDATE raw_log_files
      SET
        status = 'anomaly',
        last_seen_at = $seenAt,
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

export function listRawLogLinesInRange(
  db: DatabaseSync,
  fileId: number,
  startLineNumber: number,
  endLineNumber: number,
): RawLogLineRecord[] {
  return db
    .prepare(
      `
        SELECT *
        FROM raw_log_lines
        WHERE
          file_id = ?
          AND line_number BETWEEN ? AND ?
        ORDER BY line_number ASC
      `,
    )
    .all(
      fileId,
      startLineNumber,
      endLineNumber,
    ) as unknown as RawLogLineRecord[];
}

export function listRawLogLinesFromStart(
  db: DatabaseSync,
  fileId: number,
  endLineNumber: number,
): RawLogLineRecord[] {
  return db
    .prepare(
      `
        SELECT *
        FROM raw_log_lines
        WHERE
          file_id = ?
          AND line_number <= ?
        ORDER BY line_number ASC
      `,
    )
    .all(fileId, endLineNumber) as unknown as RawLogLineRecord[];
}
