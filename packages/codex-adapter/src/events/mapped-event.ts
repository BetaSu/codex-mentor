import type { AbstractEventRecord, AbstractEventType } from "@codex-mentor/sqlite-store";

export interface MapEventBaseOptions {
  pwd: string | null;
  timestamp: string;
  sourceFileId: number;
  sourceKey: string;
  sourceLineNumber: number;
  sessionId: string;
  updatedAt: string;
}

export interface MappedEventCandidate {
  id: string;
  source_key: string;
  source_file_id: number;
  source_line_number: number;
  session_id: string;
  timestamp: string;
  type: AbstractEventType;
  call_id: string | null;
  explicit_turn_id: string | null;
  payload_json: string;
  updated_at: string;
}

export type AbstractEventInput = Omit<AbstractEventRecord, "version">;

export function finalizeMappedEvent(
  candidate: MappedEventCandidate,
  turnId: string,
): AbstractEventInput {
  return {
    id: candidate.id,
    source_key: candidate.source_key,
    source_file_id: candidate.source_file_id,
    source_line_number: candidate.source_line_number,
    session_id: candidate.session_id,
    timestamp: candidate.timestamp,
    type: candidate.type,
    turn_id: turnId,
    call_id: candidate.call_id,
    payload_json: candidate.payload_json,
    updated_at: candidate.updated_at,
  };
}
