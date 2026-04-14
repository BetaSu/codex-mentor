import type { RawResponseItemPayload } from "@codex-mentor/codex-raw-types";
import {
  finalizeMappedEvent,
  type MapEventBaseOptions,
  type MappedEventCandidate,
} from "./mapped-event.js";
import { buildShortEventId } from "../source-keys/build-source-key.js";

export interface MapResponseItemOptions extends MapEventBaseOptions {
  payload: RawResponseItemPayload;
  turnId: string;
}

export interface MapResponseItemCandidateOptions extends MapEventBaseOptions {
  payload: RawResponseItemPayload;
}

function eventTypeForPayload(payload: RawResponseItemPayload) {
  if (!payload.knownSubtype) {
    return "unknown" as const;
  }

  switch (payload.type) {
    case "message":
      return "message" as const;
    case "function_call":
    case "function_call_output":
    case "custom_tool_call":
    case "custom_tool_call_output":
      return "invocation" as const;
    default:
      return "unknown" as const;
  }
}

function callIdForPayload(payload: RawResponseItemPayload) {
  if (!payload.knownSubtype && typeof payload.rawPayload.call_id === "string") {
    return payload.rawPayload.call_id;
  }

  if ("call_id" in payload && typeof payload.call_id === "string") {
    return payload.call_id;
  }

  return null;
}

function payloadSummary(payload: RawResponseItemPayload) {
  if (!payload.knownSubtype) {
    return {
      rawFamily: "response_item",
      rawSubtype: payload.type,
      payload: payload.rawPayload,
    };
  }

  return {
    rawFamily: "response_item",
    rawSubtype: payload.type,
    payload,
  };
}

export function mapResponseItemCandidate(
  options: MapResponseItemCandidateOptions,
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
    type: eventTypeForPayload(options.payload),
    call_id: callIdForPayload(options.payload),
    explicit_turn_id: null,
    payload_json: JSON.stringify(payloadSummary(options.payload)),
    updated_at: options.updatedAt,
  };
}

export function mapResponseItem(options: MapResponseItemOptions) {
  return finalizeMappedEvent(mapResponseItemCandidate(options), options.turnId);
}
