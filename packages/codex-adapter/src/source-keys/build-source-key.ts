import { createHash } from "node:crypto";

export interface BuildShortEventIdOptions {
  pwd: string | null;
  sessionId: string;
  sourceKey: string;
}

export function buildSessionSourceKey(
  sourceFileKey: string,
  headerEndLineNumber: number,
) {
  return `session-header:${sourceFileKey}:1-${headerEndLineNumber}`;
}

export function buildEventSourceKey(sourceFileKey: string, lineNumber: number) {
  return `event-line:${sourceFileKey}:${lineNumber}`;
}

function buildShortHashSegment(label: string, value: string, length: number) {
  return createHash("sha256")
    .update(`${label}:${value}`)
    .digest("hex")
    .slice(0, length);
}

export function buildShortEventId(options: BuildShortEventIdOptions) {
  return `${buildShortHashSegment("pwd", options.pwd ?? "", 2)}${buildShortHashSegment(
    "session",
    options.sessionId,
    4,
  )}${buildShortHashSegment("event", options.sourceKey, 10)}`;
}
