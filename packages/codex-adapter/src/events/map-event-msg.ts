import type { RawEventMsgPayload } from "@codex-mentor/codex-raw-types";
import {
  finalizeMappedEvent,
  type MapEventBaseOptions,
  type MappedEventCandidate,
} from "./mapped-event.js";
import { buildShortEventId } from "../source-keys/build-source-key.js";

export interface MapEventMsgOptions extends MapEventBaseOptions {
  payload: RawEventMsgPayload;
  turnId: string;
}

export interface MapEventMsgCandidateOptions extends MapEventBaseOptions {
  payload: RawEventMsgPayload;
}

function eventTypeForPayload(payload: RawEventMsgPayload) {
  switch (payload.type) {
    case "user_message":
    case "agent_message":
      return "message" as const;
    case "exec_command_end":
    case "patch_apply_end":
    case "web_search_end":
      return "invocation" as const;
    case "token_count":
      return "usage" as const;
    case "task_started":
    case "task_complete":
    case "turn_aborted":
    case "error":
    case "context_compacted":
      return "state" as const;
    default:
      return "unknown" as const;
  }
}

function explicitTurnIdForPayload(payload: RawEventMsgPayload) {
  if ("turn_id" in payload && typeof payload.turn_id === "string") {
    return payload.turn_id;
  }

  return null;
}

function callIdForPayload(payload: RawEventMsgPayload) {
  if ("call_id" in payload && typeof payload.call_id === "string") {
    return payload.call_id;
  }

  if (!payload.knownSubtype && typeof payload.rawPayload.call_id === "string") {
    return payload.rawPayload.call_id;
  }

  return null;
}

function payloadSummary(payload: RawEventMsgPayload) {
  if (payload.knownSubtype && payload.type === "user_message") {
    return {
      rawFamily: "event_msg",
      rawSubtype: payload.type,
      role: "user",
      message: payload.message,
      images: payload.images,
      localImages: payload.local_images,
    };
  }

  if (payload.knownSubtype && payload.type === "agent_message") {
    return {
      rawFamily: "event_msg",
      rawSubtype: payload.type,
      role: "assistant",
      message: payload.message,
      phase: payload.phase,
    };
  }

  if (!payload.knownSubtype) {
    return {
      rawFamily: "event_msg",
      rawSubtype: payload.type,
      payload: payload.rawPayload,
    };
  }

  return {
    rawFamily: "event_msg",
    rawSubtype: payload.type,
    payload,
  };
}

export function mapEventMsgCandidate(
  options: MapEventMsgCandidateOptions,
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
    explicit_turn_id: explicitTurnIdForPayload(options.payload),
    payload_json: JSON.stringify(payloadSummary(options.payload)),
    updated_at: options.updatedAt,
  };
}

export function mapEventMsg(options: MapEventMsgOptions) {
  return finalizeMappedEvent(mapEventMsgCandidate(options), options.turnId);
}
