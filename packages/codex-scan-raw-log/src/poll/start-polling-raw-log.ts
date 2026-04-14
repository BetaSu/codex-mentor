import { scanRawLogOnce } from "./scan-raw-log-once.js";

export interface StartPollingRawLogOptions {
  databasePath: string;
  sessionsRoot: string;
  pollIntervalMs?: number;
}

export function startPollingRawLog(options: StartPollingRawLogOptions): {
  stop(): void;
} {
  const pollIntervalMs = options.pollIntervalMs ?? 5000;
  let stopped = false;
  let running = false;

  const tick = async () => {
    if (stopped || running) {
      return;
    }

    running = true;

    try {
      await scanRawLogOnce({
        databasePath: options.databasePath,
        sessionsRoot: options.sessionsRoot,
      });
    } finally {
      running = false;
    }
  };

  void tick();

  const timer = setInterval(() => {
    void tick();
  }, pollIntervalMs);

  return {
    stop() {
      stopped = true;
      clearInterval(timer);
    },
  };
}
