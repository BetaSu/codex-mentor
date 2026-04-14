import { applySchema, openSQLite, type ChangeBatch } from "@codex-mentor/sqlite-store";
import { projectFileDelta, type ProjectedFileResult } from "./project-file-delta.js";

export interface ProjectChangeBatchResult {
  files: ProjectedFileResult[];
}

export async function projectChangeBatch(
  changeBatch: ChangeBatch,
): Promise<ProjectChangeBatchResult> {
  const db = openSQLite(changeBatch.databasePath);
  const files: ProjectedFileResult[] = [];

  try {
    applySchema(db);

    for (const fileDelta of changeBatch.fileDeltas) {
      db.exec("BEGIN");

      try {
        files.push(projectFileDelta(db, fileDelta));
        db.exec("COMMIT");
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    }

    return { files };
  } finally {
    db.close();
  }
}
