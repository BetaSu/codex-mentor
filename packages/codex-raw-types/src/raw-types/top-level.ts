import type { JsonValue } from "./common.js";

/** 当前语料里已知的顶层事件类型。 */
export type KnownTopLevelEventType =
  | "session_meta"
  | "turn_context"
  | "event_msg"
  | "response_item"
  | "compacted";

/** 当前语料里已知的顶层事件类型列表。 */
export const KNOWN_TOP_LEVEL_EVENT_TYPES: KnownTopLevelEventType[] = [
  "session_meta",
  "turn_context",
  "event_msg",
  "response_item",
  "compacted",
];

/** 已识别的顶层 Codex 事件包络。 */
export interface KnownTopLevelEvent {
  /** 顶层事件原始时间戳字符串。 */
  timestamp: string;
  /** 已纳入当前类型系统的顶层事件类型。 */
  type: KnownTopLevelEventType;
  /** 顶层事件原始 payload，保持 Codex 原始形状。 */
  payload: JsonValue;
  /** 标记该事件属于已知顶层类型。 */
  kind: "known";
}

/** 尚未纳入当前类型系统的顶层 Codex 事件包络。 */
export interface UnknownTopLevelEvent {
  /** 顶层事件原始时间戳字符串。 */
  timestamp: string;
  /** 当前语料里观察到但尚未建模的顶层事件类型。 */
  type: string;
  /** 未知顶层事件的原始 payload，用于后续补类型。 */
  payload: JsonValue;
  /** 标记该事件属于未知顶层类型。 */
  kind: "unknown";
}

/** 顶层 Codex 事件包络。 */
export type RawTopLevelEvent = KnownTopLevelEvent | UnknownTopLevelEvent;
