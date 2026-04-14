import type { DatabaseSync } from "node:sqlite";
import { SQLITE_SCHEMA } from "./schema.js";

export function applySchema(db: DatabaseSync) {
  db.exec(SQLITE_SCHEMA);
}
