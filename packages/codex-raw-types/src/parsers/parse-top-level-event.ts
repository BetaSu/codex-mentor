import type { JsonValue, JsonObject } from "../raw-types/common.js";
import {
  KNOWN_TOP_LEVEL_EVENT_TYPES,
  type RawTopLevelEvent,
} from "../raw-types/top-level.js";

/** 顶层事件包络校验失败信息。 */
export interface InvalidTopLevelEventError {
  /** 当前对象为什么不能视为顶层事件包络。 */
  message: string;
}

/** 顶层事件包络解析结果。 */
export type ParseTopLevelEventResult =
  | {
      ok: true;
      event: RawTopLevelEvent;
    }
  | {
      ok: false;
      error: InvalidTopLevelEventError;
    };

const KNOWN_TOP_LEVEL_EVENT_TYPE_SET = new Set(KNOWN_TOP_LEVEL_EVENT_TYPES);

function isKnownTopLevelEventType(
  value: string,
): value is (typeof KNOWN_TOP_LEVEL_EVENT_TYPES)[number] {
  return KNOWN_TOP_LEVEL_EVENT_TYPE_SET.has(
    value as (typeof KNOWN_TOP_LEVEL_EVENT_TYPES)[number],
  );
}

export function parseTopLevelEvent(
  value: JsonObject,
): ParseTopLevelEventResult {
  const timestamp = value.timestamp;
  const eventType = value.type;

  if (typeof timestamp !== "string") {
    return {
      ok: false,
      error: {
        message: "Top-level event is missing a string timestamp",
      },
    };
  }

  if (typeof eventType !== "string") {
    return {
      ok: false,
      error: {
        message: "Top-level event is missing a string type",
      },
    };
  }

  if (!("payload" in value)) {
    return {
      ok: false,
      error: {
        message: "Top-level event is missing payload",
      },
    };
  }

  const payload = value.payload as JsonValue;

  if (isKnownTopLevelEventType(eventType)) {
    return {
      ok: true,
      event: {
        kind: "known",
        timestamp,
        type: eventType,
        payload,
      },
    };
  }

  return {
    ok: true,
    event: {
      kind: "unknown",
      timestamp,
      type: eventType,
      payload,
    },
  };
}
