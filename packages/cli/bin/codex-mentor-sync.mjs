#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const packageDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const scriptPath = path.join(packageDir, "src", "cli", "codex-mentor-sync.ts");
const result = spawnSync(
  process.execPath,
  ["--import", "tsx", scriptPath, ...process.argv.slice(2)],
  {
    cwd: packageDir,
    stdio: "inherit",
  },
);

if (result.error) {
  throw result.error;
}

process.exit(result.status ?? 1);
