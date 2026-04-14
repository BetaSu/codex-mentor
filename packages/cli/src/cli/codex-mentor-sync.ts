#!/usr/bin/env node
import { resolveRuntimePaths } from "@codex-mentor/sqlite-store";
import {
  ensureWriterRunning,
  renderSyncStatus,
  runWriter,
  stopWriter,
} from "./sync-runtime.js";
import { readSyncStatus } from "./sync-status-store.js";

interface ParsedArgs {
  command: "start" | "run" | "status" | "stop" | "help";
  runtimeHome: string | undefined;
  databasePath: string | undefined;
  sessionsRoot: string | undefined;
}

function parseArgs(argv: string[]): ParsedArgs {
  let runtimeHome: string | undefined;
  let databasePath: string | undefined;
  let sessionsRoot: string | undefined;
  let command: ParsedArgs["command"] = "help";

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];

    if (!arg) {
      continue;
    }

    if (arg === "--db") {
      databasePath = argv[index + 1] ?? undefined;
      index += 1;
      continue;
    }

    if (arg === "--home") {
      runtimeHome = argv[index + 1] ?? undefined;
      index += 1;
      continue;
    }

    if (arg === "--sessions-root") {
      sessionsRoot = argv[index + 1] ?? undefined;
      index += 1;
      continue;
    }

    if (arg === "-h" || arg === "--help") {
      command = "help";
      continue;
    }

    if (["start", "run", "status", "stop"].includes(arg)) {
      command = arg as ParsedArgs["command"];
    }
  }

  return {
    command,
    runtimeHome,
    databasePath,
    sessionsRoot,
  };
}

function printUsage() {
  return [
    "Usage:",
    "  codex-mentor-sync start [--home <path>] [--db <path>] [--sessions-root <path>]",
    "  codex-mentor-sync run [--home <path>] [--db <path>] [--sessions-root <path>]",
    "  codex-mentor-sync status [--home <path>] [--db <path>] [--sessions-root <path>]",
    "  codex-mentor-sync stop [--home <path>] [--db <path>] [--sessions-root <path>]",
  ].join("\n");
}

async function main() {
  const args = parseArgs(process.argv.slice(2));

  if (args.command === "help") {
    process.stdout.write(`${printUsage()}\n`);
    return;
  }

  const runtimePaths = resolveRuntimePaths({
    runtimeHome: args.runtimeHome,
    databasePath: args.databasePath,
    sessionsRoot: args.sessionsRoot,
  });

  if (args.command === "status") {
    process.stdout.write(`${renderSyncStatus(await readSyncStatus(runtimePaths))}\n`);
    return;
  }

  if (args.command === "start") {
    const result = await ensureWriterRunning(runtimePaths);
    process.stdout.write(
      `${result.started ? "started" : "already running"} codex-mentor-sync pid=${result.status.pid ?? "unknown"}\n`,
    );
    return;
  }

  if (args.command === "stop") {
    const result = await stopWriter(runtimePaths);
    process.stdout.write(
      `${result.stopped ? "stopped" : "already stopped"} codex-mentor-sync pid=${result.status.pid ?? "none"}\n`,
    );
    return;
  }

  const result = await runWriter(runtimePaths);

  if (result.alreadyRunning) {
    process.stdout.write(
      `codex-mentor-sync already running pid=${result.status.pid ?? "unknown"}\n`,
    );
    return;
  }

  process.stdout.write("codex-mentor-sync stopped\n");
}

void main();
