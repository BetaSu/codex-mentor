import { resolveRuntimePaths } from "@codex-mentor/sqlite-store";
import { scanRawLogOnce } from "../poll/scan-raw-log-once.js";
import { startPollingRawLog } from "../poll/start-polling-raw-log.js";

interface ParsedArgs {
  databasePath: string | undefined;
  sessionsRoot: string | undefined;
  once: boolean;
  pollIntervalMs: number | undefined;
}

function parseArgs(argv: string[]): ParsedArgs {
  let databasePath: string | undefined;
  let sessionsRoot: string | undefined;
  let once = false;
  let pollIntervalMs: number | undefined;

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];

    if (arg === "--db") {
      databasePath = argv[index + 1] ?? undefined;
      index += 1;
      continue;
    }

    if (arg === "--sessions-root") {
      sessionsRoot = argv[index + 1] ?? undefined;
      index += 1;
      continue;
    }

    if (arg === "--poll-interval-ms") {
      const value = argv[index + 1];
      pollIntervalMs = value ? Number(value) : undefined;
      index += 1;
      continue;
    }

    if (arg === "--once") {
      once = true;
    }
  }

  if (pollIntervalMs !== undefined && Number.isNaN(pollIntervalMs)) {
    throw new Error("--poll-interval-ms must be a number");
  }

  return {
    databasePath,
    sessionsRoot,
    once,
    pollIntervalMs,
  };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const runtimePaths = resolveRuntimePaths({
    databasePath: args.databasePath,
    sessionsRoot: args.sessionsRoot,
  });

  if (args.once) {
    await scanRawLogOnce({
      databasePath: runtimePaths.databasePath,
      sessionsRoot: runtimePaths.sessionsRoot,
    });
    return;
  }

  startPollingRawLog({
    databasePath: runtimePaths.databasePath,
    sessionsRoot: runtimePaths.sessionsRoot,
    ...(args.pollIntervalMs === undefined
      ? {}
      : { pollIntervalMs: args.pollIntervalMs }),
  });
}

void main();
