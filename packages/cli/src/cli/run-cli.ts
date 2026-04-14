import { applySchema, openSQLite, resolveRuntimePaths } from "@codex-mentor/sqlite-store";
import { renderHelp } from "./read-help.js";
import { parseReadCliArgs } from "./read-parse-args.js";
import { renderReadCommand } from "./read-render.js";
import { ensureFreshIndex } from "./sync-runtime.js";

export async function runCli(argv: string[]) {
  const args = parseReadCliArgs(argv);

  if (args.command.kind === "help") {
    return renderHelp(args.command.topic);
  }

  const runtimePaths = resolveRuntimePaths({
    runtimeHome: args.runtimeHome,
    databasePath: args.databasePath,
    sessionsRoot: args.sessionsRoot,
  });

  await ensureFreshIndex(runtimePaths);

  const db = openSQLite(runtimePaths.databasePath);

  try {
    applySchema(db);
    return renderReadCommand(db, args.command);
  } finally {
    db.close();
  }
}

export function printUsage() {
  return renderHelp("root");
}

export function formatError(error: unknown) {
  if (error instanceof Error) {
    return error.message;
  }

  return `Unknown error: ${String(error)}`;
}
