import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export interface ResolveRuntimePathsOptions {
  runtimeHome?: string | undefined;
  databasePath?: string | undefined;
  sessionsRoot?: string | undefined;
}

export interface RuntimePaths {
  monorepoRoot: string;
  databasePath: string;
  sessionsRoot: string;
  syncRequestPath: string;
  syncStatusPath: string;
  syncLockPath: string;
}

const MONOREPO_ROOT = path.resolve(
  fileURLToPath(new URL("../../../", import.meta.url)),
);

function toAbsolutePath(value: string) {
  return path.isAbsolute(value) ? value : path.resolve(value);
}

export function resolveRuntimePaths(
  options: ResolveRuntimePathsOptions = {},
): RuntimePaths {
  const configuredRuntimeHome =
    options.runtimeHome ??
    process.env.CODEX_MENTOR_HOME ??
    path.join(os.homedir(), ".codex-mentor");
  const configuredDatabasePath =
    options.databasePath ??
    process.env.CODEX_MENTOR_DB_PATH ??
    path.join(configuredRuntimeHome, "codex-mentor.sqlite");
  const configuredSessionsRoot =
    options.sessionsRoot ??
    process.env.CODEX_MENTOR_SESSIONS_ROOT ??
    path.join(os.homedir(), ".codex", "sessions");

  const runtimeDirectory = path.dirname(toAbsolutePath(configuredDatabasePath));

  return {
    monorepoRoot: MONOREPO_ROOT,
    databasePath: toAbsolutePath(configuredDatabasePath),
    sessionsRoot: toAbsolutePath(configuredSessionsRoot),
    syncRequestPath: path.join(runtimeDirectory, "codex-mentor-sync.request.json"),
    syncStatusPath: path.join(runtimeDirectory, "codex-mentor-sync.status.json"),
    syncLockPath: path.join(runtimeDirectory, "codex-mentor-sync.lock"),
  };
}
