import path from "node:path";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import type { RuntimePaths } from "@codex-mentor/sqlite-store";

export const DEFAULT_SYNC_POLL_INTERVAL_MS = 2000;
const DEFAULT_HEALTH_TIMEOUT_MS = DEFAULT_SYNC_POLL_INTERVAL_MS * 3;

export type SyncWriterState = "stopped" | "idle" | "scanning";

export interface SyncStatusRecord {
  version: 1;
  writerState: SyncWriterState;
  pid: number | null;
  heartbeatAt: string | null;
  pollIntervalMs: number;
  requestedGeneration: number;
  completedGeneration: number;
  startedAt: string | null;
  lastScanStartedAt: string | null;
  lastScanCompletedAt: string | null;
}

export interface SyncRequestRecord {
  version: 1;
  requestedGeneration: number;
  updatedAt: string | null;
}

export interface SyncLockRecord {
  version: 1;
  pid: number;
  startedAt: string;
}

function defaultSyncRequest(): SyncRequestRecord {
  return {
    version: 1,
    requestedGeneration: 0,
    updatedAt: null,
  };
}

export function defaultSyncStatus(
  pollIntervalMs = DEFAULT_SYNC_POLL_INTERVAL_MS,
): SyncStatusRecord {
  return {
    version: 1,
    writerState: "stopped",
    pid: null,
    heartbeatAt: null,
    pollIntervalMs,
    requestedGeneration: 0,
    completedGeneration: 0,
    startedAt: null,
    lastScanStartedAt: null,
    lastScanCompletedAt: null,
  };
}

async function readJsonFile<T>(filePath: string): Promise<T | null> {
  try {
    const content = await readFile(filePath, "utf8");
    return JSON.parse(content) as T;
  } catch (error) {
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      (error as { code?: string }).code === "ENOENT"
    ) {
      return null;
    }

    throw error;
  }
}

async function writeJsonFileAtomic(filePath: string, value: unknown) {
  await mkdir(path.dirname(filePath), { recursive: true });
  const tempPath = `${filePath}.tmp-${process.pid}-${Date.now()}`;
  await writeFile(tempPath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
  await rename(tempPath, filePath);
}

export function isProcessAlive(pid: number | null) {
  if (!pid) {
    return false;
  }

  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

export function isWriterHealthy(
  status: SyncStatusRecord,
  options?: {
    now?: number;
    heartbeatTimeoutMs?: number;
  },
) {
  if (status.writerState === "stopped" || !status.pid || !status.heartbeatAt) {
    return false;
  }

  if (!isProcessAlive(status.pid)) {
    return false;
  }

  const now = options?.now ?? Date.now();
  const heartbeatAt = Date.parse(status.heartbeatAt);

  if (Number.isNaN(heartbeatAt)) {
    return false;
  }

  return now - heartbeatAt <= (options?.heartbeatTimeoutMs ?? DEFAULT_HEALTH_TIMEOUT_MS);
}

export async function readSyncStatus(paths: RuntimePaths) {
  return (await readJsonFile<SyncStatusRecord>(paths.syncStatusPath)) ??
    defaultSyncStatus();
}

export async function writeSyncStatus(
  paths: RuntimePaths,
  status: SyncStatusRecord,
) {
  await writeJsonFileAtomic(paths.syncStatusPath, status);
}

export async function readSyncRequest(paths: RuntimePaths) {
  return (await readJsonFile<SyncRequestRecord>(paths.syncRequestPath)) ??
    defaultSyncRequest();
}

export async function writeSyncRequest(
  paths: RuntimePaths,
  request: SyncRequestRecord,
) {
  await writeJsonFileAtomic(paths.syncRequestPath, request);
}

export async function requestFreshGeneration(paths: RuntimePaths) {
  const [status, request] = await Promise.all([
    readSyncStatus(paths),
    readSyncRequest(paths),
  ]);
  const requestedGeneration =
    Math.max(
      status.requestedGeneration,
      status.completedGeneration,
      request.requestedGeneration,
    ) + 1;

  await writeSyncRequest(paths, {
    version: 1,
    requestedGeneration,
    updatedAt: new Date().toISOString(),
  });

  return requestedGeneration;
}

export async function readSyncLock(paths: RuntimePaths) {
  return await readJsonFile<SyncLockRecord>(paths.syncLockPath);
}

export async function writeSyncLock(paths: RuntimePaths, lock: SyncLockRecord) {
  await writeJsonFileAtomic(paths.syncLockPath, lock);
}

export async function removeSyncLock(paths: RuntimePaths) {
  await rm(paths.syncLockPath, { force: true });
}
