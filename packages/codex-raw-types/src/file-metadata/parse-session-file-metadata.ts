import path from "node:path";
import type { SessionFileMetadata } from "./session-file-metadata.js";

const SESSIONS_ROOT = path.join(process.env.HOME ?? "", ".codex", "sessions");

export function parseSessionFileMetadata(
  absolutePath: string,
): SessionFileMetadata {
  const relativePath = path.relative(SESSIONS_ROOT, absolutePath);
  const fileName = path.basename(absolutePath);
  const parts = relativePath.split(path.sep);
  const [directoryYear = "", directoryMonth = "", directoryDay = ""] = parts;
  const match =
    /^rollout-(\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2})-(.+)\.jsonl$/.exec(fileName);

  return {
    absolutePath,
    relativePath,
    fileName,
    directoryYear,
    directoryMonth,
    directoryDay,
    rolloutTimestampPart: match?.[1] ?? null,
    fileSessionIdHint: match?.[2] ?? null,
    fileGroupKey: match ? `rollout-${match[1]}` : null,
  };
}
