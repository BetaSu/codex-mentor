import { spawn } from "node:child_process";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { scanRawLogOnce } from "@codex-mentor/codex-scan-raw-log";
import type { RuntimePaths } from "@codex-mentor/sqlite-store";
import {
  DEFAULT_SYNC_POLL_INTERVAL_MS,
  defaultSyncStatus,
  isProcessAlive,
  isWriterHealthy,
  readSyncLock,
  readSyncRequest,
  readSyncStatus,
  removeSyncLock,
  requestFreshGeneration,
  type SyncStatusRecord,
  writeSyncStatus,
} from "./sync-status-store.js";

const WRITER_START_TIMEOUT_MS = 5000;
const FRESH_INDEX_TIMEOUT_MS = 15000;
const WAIT_STEP_MS = 100;

function sleep(milliseconds: number) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function sanitizeChildEnv() {
  const env = {
    ...process.env,
  };

  delete env.NODE_OPTIONS;
  delete env.VSCODE_INSPECTOR_OPTIONS;
  delete env.VSCODE_INJECTION;

  return env;
}

function isSourceCliRuntime() {
  return import.meta.url.endsWith(".ts");
}

async function acquireWriterLock(paths: RuntimePaths) {
  while (true) {
    try {
      await writeFile(
        paths.syncLockPath,
        `${JSON.stringify({
          version: 1,
          pid: process.pid,
          startedAt: new Date().toISOString(),
        })}\n`,
        {
          encoding: "utf8",
          flag: "wx",
        },
      );
      return true;
    } catch (error) {
      if (
        !error ||
        typeof error !== "object" ||
        !("code" in error) ||
        (error as { code?: string }).code !== "EEXIST"
      ) {
        throw error;
      }

      const lock = await readSyncLock(paths);

      if (lock && isProcessAlive(lock.pid)) {
        return false;
      }

      await removeSyncLock(paths);
    }
  }
}

async function waitForHealthyWriter(
  paths: RuntimePaths,
  timeoutMs = WRITER_START_TIMEOUT_MS,
) {
  const deadline = Date.now() + timeoutMs;

  while (Date.now() <= deadline) {
    const status = await readSyncStatus(paths);

    if (isWriterHealthy(status)) {
      return status;
    }

    await sleep(WAIT_STEP_MS);
  }

  throw new Error("Timed out waiting for codex-mentor-sync to become healthy");
}

function writerCommandArgs(paths: RuntimePaths) {
  const runtimeArgs = [
    "run",
    "--db",
    paths.databasePath,
    "--sessions-root",
    paths.sessionsRoot,
  ];

  if (isSourceCliRuntime()) {
    return [
      "--import",
      "tsx",
      path.resolve(import.meta.dirname, "codex-mentor-sync.ts"),
      ...runtimeArgs,
    ];
  }

  return [
    path.resolve(import.meta.dirname, "codex-mentor-sync.js"),
    ...runtimeArgs,
  ];
}

function writerCwd() {
  return isSourceCliRuntime()
    ? path.resolve(import.meta.dirname, "..")
    : import.meta.dirname;
}

function buildHeartbeatStatus(options: {
  previous: SyncStatusRecord;
  writerState: SyncStatusRecord["writerState"];
  pid: number | null;
  requestedGeneration: number;
  completedGeneration: number;
  pollIntervalMs: number;
  startedAt: string | null;
  lastScanStartedAt?: string | null;
  lastScanCompletedAt?: string | null;
}) {
  return {
    version: 1 as const,
    writerState: options.writerState,
    pid: options.pid,
    heartbeatAt: options.pid ? new Date().toISOString() : null,
    pollIntervalMs: options.pollIntervalMs,
    requestedGeneration: options.requestedGeneration,
    completedGeneration: options.completedGeneration,
    startedAt: options.startedAt,
    lastScanStartedAt:
      options.lastScanStartedAt ?? options.previous.lastScanStartedAt,
    lastScanCompletedAt:
      options.lastScanCompletedAt ?? options.previous.lastScanCompletedAt,
  } satisfies SyncStatusRecord;
}

export async function ensureWriterRunning(paths: RuntimePaths) {
  const currentStatus = await readSyncStatus(paths);

  if (isWriterHealthy(currentStatus)) {
    return {
      started: false,
      status: currentStatus,
    };
  }

  const child = spawn(process.execPath, writerCommandArgs(paths), {
    cwd: writerCwd(),
    detached: true,
    env: sanitizeChildEnv(),
    stdio: "ignore",
  });
  child.unref();

  const status = await waitForHealthyWriter(paths);

  return {
    started: true,
    status,
  };
}

export async function waitForCompletedGeneration(
  paths: RuntimePaths,
  generation: number,
  timeoutMs = FRESH_INDEX_TIMEOUT_MS,
) {
  const deadline = Date.now() + timeoutMs;

  while (Date.now() <= deadline) {
    const status = await readSyncStatus(paths);

    if (status.completedGeneration >= generation && isWriterHealthy(status)) {
      return status;
    }

    if (!isWriterHealthy(status)) {
      await ensureWriterRunning(paths);
    }

    await sleep(WAIT_STEP_MS);
  }

  throw new Error(
    `Timed out waiting for completed generation ${generation} from codex-mentor-sync`,
  );
}

export async function ensureFreshIndex(paths: RuntimePaths) {
  await ensureWriterRunning(paths);
  const requestedGeneration = await requestFreshGeneration(paths);
  const status = await waitForCompletedGeneration(paths, requestedGeneration);

  return {
    requestedGeneration,
    status,
  };
}

export async function runWriter(
  paths: RuntimePaths,
  options?: {
    pollIntervalMs?: number;
  },
) {
  const pollIntervalMs = options?.pollIntervalMs ?? DEFAULT_SYNC_POLL_INTERVAL_MS;
  const acquired = await acquireWriterLock(paths);

  if (!acquired) {
    return {
      alreadyRunning: true,
      status: await readSyncStatus(paths),
    };
  }

  let stopRequested = false;
  const startedAt = new Date().toISOString();
  const onStopSignal = () => {
    stopRequested = true;
  };

  process.on("SIGTERM", onStopSignal);
  process.on("SIGINT", onStopSignal);

  try {
    let status = await readSyncStatus(paths);
    let request = await readSyncRequest(paths);
    let requestedGeneration = Math.max(
      status.requestedGeneration,
      request.requestedGeneration,
    );
    let completedGeneration = status.completedGeneration;
    let nextScheduledScanAt = Date.now() + pollIntervalMs;

    status = buildHeartbeatStatus({
      previous: status,
      writerState: "idle",
      pid: process.pid,
      requestedGeneration,
      completedGeneration,
      pollIntervalMs,
      startedAt,
    });
    await writeSyncStatus(paths, status);

    while (!stopRequested) {
      request = await readSyncRequest(paths);
      requestedGeneration = Math.max(requestedGeneration, request.requestedGeneration);
      const shouldRunScheduledScan = Date.now() >= nextScheduledScanAt;

      if (requestedGeneration > completedGeneration || shouldRunScheduledScan) {
        const scanStartedAt = new Date().toISOString();

        status = buildHeartbeatStatus({
          previous: status,
          writerState: "scanning",
          pid: process.pid,
          requestedGeneration,
          completedGeneration,
          pollIntervalMs,
          startedAt,
          lastScanStartedAt: scanStartedAt,
        });
        await writeSyncStatus(paths, status);

        await scanRawLogOnce({
          databasePath: paths.databasePath,
          sessionsRoot: paths.sessionsRoot,
        });

        request = await readSyncRequest(paths);
        requestedGeneration = Math.max(requestedGeneration, request.requestedGeneration);
        completedGeneration = Math.max(
          completedGeneration + 1,
          requestedGeneration,
        );
        nextScheduledScanAt = Date.now() + pollIntervalMs;

        status = buildHeartbeatStatus({
          previous: status,
          writerState: "idle",
          pid: process.pid,
          requestedGeneration,
          completedGeneration,
          pollIntervalMs,
          startedAt,
          lastScanCompletedAt: new Date().toISOString(),
        });
        await writeSyncStatus(paths, status);
        continue;
      }

      status = buildHeartbeatStatus({
        previous: status,
        writerState: "idle",
        pid: process.pid,
        requestedGeneration,
        completedGeneration,
        pollIntervalMs,
        startedAt,
      });
      await writeSyncStatus(paths, status);
      await sleep(WAIT_STEP_MS);
    }

    status = buildHeartbeatStatus({
      previous: status,
      writerState: "stopped",
      pid: null,
      requestedGeneration,
      completedGeneration,
      pollIntervalMs,
      startedAt,
    });
    await writeSyncStatus(paths, status);

    return {
      alreadyRunning: false,
      status,
    };
  } finally {
    process.off("SIGTERM", onStopSignal);
    process.off("SIGINT", onStopSignal);
    await removeSyncLock(paths);
  }
}

export async function stopWriter(paths: RuntimePaths) {
  const status = await readSyncStatus(paths);
  const pid = status.pid ?? (await readSyncLock(paths))?.pid ?? null;

  if (!pid || !isProcessAlive(pid)) {
    await removeSyncLock(paths);
    const stoppedStatus = defaultSyncStatus(status.pollIntervalMs);
    stoppedStatus.requestedGeneration = status.requestedGeneration;
    stoppedStatus.completedGeneration = status.completedGeneration;
    stoppedStatus.lastScanStartedAt = status.lastScanStartedAt;
    stoppedStatus.lastScanCompletedAt = status.lastScanCompletedAt;
    await writeSyncStatus(paths, stoppedStatus);

    return {
      stopped: false,
      status: stoppedStatus,
    };
  }

  process.kill(pid, "SIGTERM");
  const deadline = Date.now() + 5000;

  while (Date.now() <= deadline) {
    if (!isProcessAlive(pid)) {
      break;
    }

    await sleep(WAIT_STEP_MS);
  }

  if (isProcessAlive(pid)) {
    process.kill(pid, "SIGKILL");
  }

  await removeSyncLock(paths);
  const nextStatus = await readSyncStatus(paths);
  const stoppedStatus =
    nextStatus.writerState === "stopped"
      ? nextStatus
      : {
          ...nextStatus,
          writerState: "stopped" as const,
          pid: null,
          heartbeatAt: null,
        };
  await writeSyncStatus(paths, stoppedStatus);

  return {
    stopped: true,
    status: stoppedStatus,
  };
}

export function renderSyncStatus(status: SyncStatusRecord) {
  const healthy = isWriterHealthy(status);
  const heartbeatAgeMs = status.heartbeatAt
    ? Math.max(0, Date.now() - Date.parse(status.heartbeatAt))
    : null;

  return [
    "Sync Status",
    "-----------",
    `writer: ${status.writerState === "stopped" ? "stopped" : "running"}`,
    `healthy: ${healthy ? "yes" : "no"}`,
    `pid: ${status.pid ?? "none"}`,
    `poll interval ms: ${status.pollIntervalMs}`,
    `requested generation: ${status.requestedGeneration}`,
    `completed generation: ${status.completedGeneration}`,
    `heartbeat age ms: ${heartbeatAgeMs ?? "n/a"}`,
  ].join("\n");
}
