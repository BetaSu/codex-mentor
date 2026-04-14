import { createHash } from "node:crypto";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { projectChangeBatch as projectAbstractChangeBatch } from "@codex-mentor/codex-adapter";
import {
  applySchema,
  type ChangeBatch,
  type ChangeBatchFileDelta,
  insertRawLogLines,
  markRawLogFileAnomaly,
  openSQLite,
  type RawLogFileRecord,
  updateRawLogFileIngestionState,
  upsertRawLogFile,
} from "@codex-mentor/sqlite-store";
import {
  findSessionFiles,
  parseSessionFileMetadata,
} from "@codex-mentor/codex-raw-types";
import { readCompleteJsonlSnapshot } from "./read-complete-jsonl-snapshot.js";

export interface ScanRawLogOnceOptions {
  databasePath: string;
  sessionsRoot: string;
  projectChangeBatch?: (changeBatch: ChangeBatch) => Promise<void>;
}

function buildSourceFileKey(absolutePath: string) {
  const normalized = path.normalize(absolutePath).replaceAll(path.sep, "/");
  return `file-path:${normalized}`;
}

function contentHash(rawText: string) {
  return createHash("sha256").update(rawText).digest("hex");
}

function withTransaction<T>(
  db: ReturnType<typeof openSQLite>,
  work: () => T,
  rollbackWork?: () => void,
): T {
  db.exec("BEGIN");

  try {
    const result = work();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");

    if (rollbackWork) {
      rollbackWork();
    }

    throw error;
  }
}

function detectMode(file: RawLogFileRecord): ChangeBatchFileDelta["mode"] {
  return file.last_ingested_line_number === 0 ? "bootstrap" : "append";
}

export async function scanRawLogOnce(
  options: ScanRawLogOnceOptions,
): Promise<ChangeBatch> {
  await mkdir(path.dirname(options.databasePath), { recursive: true });
  const db = openSQLite(options.databasePath);
  const projectChangeBatch =
    options.projectChangeBatch ?? projectAbstractChangeBatch;
  const fileDeltas: ChangeBatchFileDelta[] = [];

  try {
    applySchema(db);

    const sessionFiles = await findSessionFiles(options.sessionsRoot);

    for (const sessionFile of sessionFiles) {
      const metadata = parseSessionFileMetadata(sessionFile);
      const file = upsertRawLogFile(db, {
        absolutePath: metadata.absolutePath,
        relativePath: metadata.relativePath,
        fileName: metadata.fileName,
        directoryYear: metadata.directoryYear,
        directoryMonth: metadata.directoryMonth,
        directoryDay: metadata.directoryDay,
        sourceFileKey: buildSourceFileKey(metadata.absolutePath),
        seenAt: new Date().toISOString(),
      });
      const snapshot = await readCompleteJsonlSnapshot(sessionFile);
      const completeLineCount = snapshot.completeLines.length;

      if (completeLineCount < file.last_ingested_line_number) {
        markRawLogFileAnomaly(db, {
          fileId: file.id,
          seenAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
        continue;
      }

      if (completeLineCount === file.last_ingested_line_number) {
        continue;
      }

      const previousLineNumber = file.last_ingested_line_number;
      const appendedLines = snapshot.completeLines.slice(previousLineNumber);
      const mode = detectMode(file);

      withTransaction(
        db,
        () => {
          const inserted = insertRawLogLines(db, {
            fileId: file.id,
            lines: appendedLines.map((rawText, index) => ({
              lineNumber: previousLineNumber + index + 1,
              rawText,
              contentHash: contentHash(rawText),
              createdAt: new Date().toISOString(),
            })),
          });

          if (inserted.contentMismatchLineNumber !== null) {
            throw new Error(
              `raw log line mismatch at ${file.absolute_path}:${inserted.contentMismatchLineNumber}`,
            );
          }

          updateRawLogFileIngestionState(db, {
            fileId: file.id,
            lastIngestedLineNumber: completeLineCount,
            lastSeenAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          });

          fileDeltas.push({
            sourceFileKey: file.source_file_key,
            rawLogFileId: file.id,
            mode,
            startLineNumber: previousLineNumber + 1,
            endLineNumber: completeLineCount,
          });
        },
        () => {
          markRawLogFileAnomaly(db, {
            fileId: file.id,
            seenAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          });
        },
      );
    }

    const changeBatch = {
      databasePath: options.databasePath,
      fileDeltas,
    } satisfies ChangeBatch;

    if (changeBatch.fileDeltas.length > 0) {
      await projectChangeBatch(changeBatch);
    }

    return changeBatch;
  } finally {
    db.close();
  }
}
