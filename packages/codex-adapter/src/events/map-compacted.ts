import type { JsonValue } from "@codex-mentor/codex-raw-types";
import {
  finalizeMappedEvent,
  type MapEventBaseOptions,
  type MappedEventCandidate,
} from "./mapped-event.js";
import { buildShortEventId } from "../source-keys/build-source-key.js";

export interface MapCompactedOptions extends MapEventBaseOptions {
  payload: JsonValue;
  turnId: string;
}

export interface MapCompactedCandidateOptions extends MapEventBaseOptions {
  payload: JsonValue;
}

export function mapCompactedCandidate(
  options: MapCompactedCandidateOptions,
): MappedEventCandidate {
  return {
    id: buildShortEventId({
      pwd: options.pwd,
      sessionId: options.sessionId,
      sourceKey: options.sourceKey,
    }),
    source_key: options.sourceKey,
    source_file_id: options.sourceFileId,
    source_line_number: options.sourceLineNumber,
    session_id: options.sessionId,
    timestamp: options.timestamp,
    type: "state",
    call_id: null,
    explicit_turn_id: null,
    payload_json: JSON.stringify({
      rawFamily: "compacted",
      payload: options.payload,
    }),
    updated_at: options.updatedAt,
  };
}

export function mapCompacted(options: MapCompactedOptions) {
  return finalizeMappedEvent(mapCompactedCandidate(options), options.turnId);
}
