import type { AbstractSessionRecord } from "@codex-mentor/sqlite-store";
import type { RawSessionMetaPayload } from "@codex-mentor/codex-raw-types";
import { buildSessionSourceKey } from "../source-keys/build-source-key.js";

export interface HeaderMetaLine {
  lineNumber: number;
  payload: RawSessionMetaPayload;
}

export interface ProjectAbstractSessionInput {
  sourceFileId: number;
  sourceFileKey: string;
  headerMetas: HeaderMetaLine[];
  updatedAt: string;
}

function deriveRelationship(
  primaryMeta: RawSessionMetaPayload,
): AbstractSessionRecord["relationship"] {
  const source = primaryMeta.source;
  const threadSpawn =
    typeof source === "object" &&
    typeof source.subagent === "object" &&
    source.subagent?.thread_spawn
      ? source.subagent.thread_spawn
      : undefined;

  if (threadSpawn) {
    return "subAgent";
  }

  if (primaryMeta.forked_from_id) {
    return typeof source === "string" && source === "cli" ? "continued" : "forked";
  }

  if (typeof source === "object" && source.subagent) {
    return "unknown";
  }

  return "root";
}

function deriveRelatedSessionId(
  primaryMeta: RawSessionMetaPayload,
  secondaryMeta: RawSessionMetaPayload | undefined,
) {
  if (primaryMeta.forked_from_id) {
    return primaryMeta.forked_from_id;
  }

  const source = primaryMeta.source;
  const threadSpawn =
    typeof source === "object" &&
    typeof source.subagent === "object" &&
    source.subagent?.thread_spawn
      ? source.subagent.thread_spawn
      : undefined;

  if (threadSpawn?.parent_thread_id) {
    return threadSpawn.parent_thread_id;
  }

  return secondaryMeta?.id ?? null;
}

export function projectAbstractSession(
  input: ProjectAbstractSessionInput,
): AbstractSessionRecord {
  const primaryMeta = input.headerMetas[0]?.payload;

  if (!primaryMeta) {
    throw new Error("Cannot project an abstract session without header metas");
  }

  const secondaryMeta = input.headerMetas[1]?.payload;
  const sourceEndLineNumber =
    input.headerMetas[input.headerMetas.length - 1]?.lineNumber ?? 1;
  const sourceKey = buildSessionSourceKey(
    input.sourceFileKey,
    sourceEndLineNumber,
  );

  return {
    id: sourceKey,
    source_key: sourceKey,
    source_file_id: input.sourceFileId,
    source_start_line_number: 1,
    source_end_line_number: sourceEndLineNumber,
    session_id: primaryMeta.id,
    pwd: primaryMeta.cwd,
    started_at: primaryMeta.timestamp,
    ended_at: null,
    related_session_id: deriveRelatedSessionId(primaryMeta, secondaryMeta),
    relationship: deriveRelationship(primaryMeta),
    agent_role: primaryMeta.agent_role ?? null,
    payload_json: JSON.stringify({
      headerMetaCount: input.headerMetas.length,
      metas: input.headerMetas.map((meta) => meta.payload),
    }),
    updated_at: input.updatedAt,
  };
}
