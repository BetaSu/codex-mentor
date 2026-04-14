import type { JsonObject, JsonValue } from "./common.js";

/** `event_msg.user_message.text_elements[]` 的当前观察形状。 */
export interface EventMsgTextElement extends JsonObject {
  /** 保留原始文本元素对象形状，当前阶段不做进一步抽象。 */
  [key: string]: JsonValue;
}

/** `event_msg.token_count.info.*_token_usage` 的当前观察形状。 */
export interface EventMsgTokenUsage {
  /** 输入 token 数。 */
  input_tokens: number;
  /** 命中缓存的输入 token 数。 */
  cached_input_tokens: number;
  /** 输出 token 数。 */
  output_tokens: number;
  /** 推理输出 token 数。 */
  reasoning_output_tokens: number;
  /** 总 token 数。 */
  total_tokens: number;
}

/** `event_msg.token_count.info` 为对象时的当前观察形状。 */
export interface EventMsgTokenCountInfo {
  /** 当前累计 token 使用量。 */
  total_token_usage: EventMsgTokenUsage;
  /** 最近一次请求的 token 使用量。 */
  last_token_usage: EventMsgTokenUsage;
  /** 当前模型上下文窗口。 */
  model_context_window: number;
}

/** `event_msg.token_count.rate_limits.primary|secondary` 的当前观察形状。 */
export interface EventMsgRateLimitWindow {
  /** 当前窗口已使用百分比。 */
  used_percent: number;
  /** 当前窗口分钟数。 */
  window_minutes: number;
  /** 当前窗口重置时间。 */
  resets_at: number;
}

/** `event_msg.token_count.rate_limits.credits` 为对象时的当前观察形状。 */
export interface EventMsgCredits {
  /** 当前账号是否有 credits。 */
  has_credits: boolean;
  /** 当前账号是否无限 credits。 */
  unlimited: boolean;
  /** 当前 credits 余额。 */
  balance: string | null;
}

/** `event_msg.token_count.rate_limits` 的当前观察形状。 */
export interface EventMsgRateLimits {
  /** 当前限流桶 id。 */
  limit_id: string | null;
  /** 当前限流桶名称。 */
  limit_name: string | null;
  /** 主限流信息。 */
  primary: EventMsgRateLimitWindow | null;
  /** 次限流信息。 */
  secondary: EventMsgRateLimitWindow | null;
  /** 积分信息。 */
  credits: EventMsgCredits | null;
  /** 套餐类型，仅基于当前语料观察。 */
  plan_type: string | null;
}

/** `event_msg.exec_command_end.duration` 的当前观察形状。 */
export interface EventMsgDuration {
  /** 持续时间秒数。 */
  secs: number;
  /** 持续时间纳秒数。 */
  nanos: number;
}

/** 已建模的 `event_msg.exec_command_end.parsed_cmd[]` read 语义。 */
export interface EventMsgParsedReadCommand {
  /** 当前解析命令类型。 */
  type: "read";
  /** 原始命令文本。 */
  cmd: string;
  /** 被读取的文件名。 */
  name: string;
  /** 被读取的路径。 */
  path: string;
}

/** 已建模的 `event_msg.exec_command_end.parsed_cmd[]` search 语义。 */
export interface EventMsgParsedSearchCommand {
  /** 当前解析命令类型。 */
  type: "search";
  /** 原始命令文本。 */
  cmd: string;
  /** 搜索查询文本。 */
  query: string;
  /** 搜索路径，当前语料里既可能为字符串也可能为 `null`。 */
  path: string | null;
}

/** 已建模的 `event_msg.exec_command_end.parsed_cmd[]` list_files 语义。 */
export interface EventMsgParsedListFilesCommand {
  /** 当前解析命令类型。 */
  type: "list_files";
  /** 原始命令文本。 */
  cmd: string;
  /** 列举路径，当前语料里既可能为字符串也可能为 `null`。 */
  path: string | null;
}

/** 已建模的 `event_msg.exec_command_end.parsed_cmd[]` unknown 语义。 */
export interface EventMsgParsedUnknownCommand {
  /** 当前解析命令类型。 */
  type: "unknown";
  /** 原始命令文本。 */
  cmd: string;
}

/** `event_msg.exec_command_end.parsed_cmd[]` 的当前建模集合。 */
export type EventMsgParsedCommand =
  | EventMsgParsedReadCommand
  | EventMsgParsedSearchCommand
  | EventMsgParsedListFilesCommand
  | EventMsgParsedUnknownCommand;

/** 已建模的 `event_msg.patch_apply_end.changes[*]` add 条目。 */
export interface EventMsgPatchAddChange {
  /** 当前变更条目类型。 */
  type: "add";
  /** 新增文件内容。 */
  content: string;
}

/** 已建模的 `event_msg.patch_apply_end.changes[*]` update 条目。 */
export interface EventMsgPatchUpdateChange {
  /** 当前变更条目类型。 */
  type: "update";
  /** 统一 diff 文本。 */
  unified_diff: string;
  /** 文件移动目标路径。 */
  move_path: string | null;
}

/** `event_msg.patch_apply_end.changes[*]` 的当前建模集合。 */
export type EventMsgPatchChange =
  | EventMsgPatchAddChange
  | EventMsgPatchUpdateChange;

/** `event_msg.entered_review_mode.target` 的当前观察形状。 */
export interface EventMsgReviewTarget extends JsonObject {
  /** 当前阶段保留 review target 的原始对象形状。 */
  [key: string]: JsonValue;
}

/** 已建模的 `event_msg.task_started` payload。 */
export interface RawTaskStartedEventMsg {
  /** 标记当前 payload 属于已知 subtype。 */
  knownSubtype: true;
  /** `event_msg` 的 subtype。 */
  type: "task_started";
  /** 当前任务对应的 turn id。 */
  turn_id: string;
  /** 当前任务使用的模型上下文窗口。 */
  model_context_window: number;
  /** 当前任务所属协作模式种类，仅基于当前语料观察。 */
  collaboration_mode_kind?: string;
}

/** 已建模的 `event_msg.user_message` payload。 */
export interface RawUserMessageEventMsg {
  /** 标记当前 payload 属于已知 subtype。 */
  knownSubtype: true;
  /** `event_msg` 的 subtype。 */
  type: "user_message";
  /** 用户原始消息文本。 */
  message: string;
  /** 用户消息附带的远程图片引用列表。 */
  images: JsonValue[];
  /** 用户消息附带的本地图片引用列表。 */
  local_images: JsonValue[];
  /** 用户消息里的文本占位元素列表。 */
  text_elements: EventMsgTextElement[];
}

/** 已建模的 `event_msg.agent_message` payload。 */
export interface RawAgentMessageEventMsg {
  /** 标记当前 payload 属于已知 subtype。 */
  knownSubtype: true;
  /** `event_msg` 的 subtype。 */
  type: "agent_message";
  /** agent 输出的消息文本。 */
  message: string;
  /** 当前消息所属阶段，例如 `commentary`。 */
  phase: string | null;
  /** 当前消息关联的 memory citation，当前语料里常见为 `null`。 */
  memory_citation?: JsonValue;
}

/** 已建模的 `event_msg.token_count` payload。 */
export interface RawTokenCountEventMsg {
  /** 标记当前 payload 属于已知 subtype。 */
  knownSubtype: true;
  /** `event_msg` 的 subtype。 */
  type: "token_count";
  /** token 统计信息，当前语料里既可能为对象也可能为 `null`。 */
  info: EventMsgTokenCountInfo | null;
  /** 当前回合的限流信息。 */
  rate_limits: EventMsgRateLimits;
}

/** 已建模的 `event_msg.task_complete` payload。 */
export interface RawTaskCompleteEventMsg {
  /** 标记当前 payload 属于已知 subtype。 */
  knownSubtype: true;
  /** `event_msg` 的 subtype。 */
  type: "task_complete";
  /** 当前完成任务对应的 turn id。 */
  turn_id: string;
  /** 当前任务结束时最后一条 agent 消息，当前语料里可能为 `null`。 */
  last_agent_message: string | null;
}

/** 已建模的 `event_msg.exec_command_end` payload。 */
export interface RawExecCommandEndEventMsg {
  /** 标记当前 payload 属于已知 subtype。 */
  knownSubtype: true;
  /** `event_msg` 的 subtype。 */
  type: "exec_command_end";
  /** 对应工具调用 id。 */
  call_id: string;
  /** 当前进程 id。 */
  process_id: string;
  /** 当前回合 id。 */
  turn_id: string;
  /** 原始命令参数数组。 */
  command: string[];
  /** 当前命令工作目录。 */
  cwd: string;
  /** 解析后的命令语义列表，当前语料里也可能为 `null`。 */
  parsed_cmd: EventMsgParsedCommand[] | null;
  /** 命令来源。 */
  source: string;
  /** 原始标准输出。 */
  stdout: string;
  /** 原始标准错误。 */
  stderr: string;
  /** 聚合输出文本。 */
  aggregated_output: string;
  /** 退出码。 */
  exit_code: number;
  /** 格式化后的输出。 */
  formatted_output: string;
  /** 命令持续时间。 */
  duration: EventMsgDuration;
  /** 当前命令结束状态。 */
  status: string;
}

/** 已建模的 `event_msg.patch_apply_end` payload。 */
export interface RawPatchApplyEndEventMsg {
  /** 标记当前 payload 属于已知 subtype。 */
  knownSubtype: true;
  /** `event_msg` 的 subtype。 */
  type: "patch_apply_end";
  /** 对应 patch 调用 id。 */
  call_id: string;
  /** 当前回合 id。 */
  turn_id: string;
  /** patch 工具原始标准输出。 */
  stdout: string;
  /** patch 工具原始标准错误。 */
  stderr: string;
  /** patch 是否成功。 */
  success: boolean;
  /** 文件变更摘要，键为绝对文件路径。 */
  changes: Record<string, EventMsgPatchChange>;
  /** 当前 patch 结束状态。 */
  status: string;
}

/** 已建模的 `event_msg.turn_aborted` payload。 */
export interface RawTurnAbortedEventMsg {
  /** 标记当前 payload 属于已知 subtype。 */
  knownSubtype: true;
  /** `event_msg` 的 subtype。 */
  type: "turn_aborted";
  /** 被中止的回合 id。 */
  turn_id: string;
  /** 中止原因。 */
  reason: string;
}

/** 已建模的 `event_msg.web_search_end` payload。 */
export interface RawWebSearchEndEventMsg {
  /** 标记当前 payload 属于已知 subtype。 */
  knownSubtype: true;
  /** `event_msg` 的 subtype。 */
  type: "web_search_end";
  /** 对应 web search 调用 id。 */
  call_id: string;
  /** 原始查询文本。 */
  query: string;
  /** 当前搜索动作对象，部分语料里出现。 */
  action?: JsonObject;
}

/** 已建模的 `event_msg.agent_reasoning` payload。 */
export interface RawAgentReasoningEventMsg {
  knownSubtype: true;
  type: "agent_reasoning";
  /** 中间推理提示文本。 */
  text: string;
}

/** 已建模的 `event_msg.collab_waiting_end` payload。 */
export interface RawCollabWaitingEndEventMsg {
  knownSubtype: true;
  type: "collab_waiting_end";
  /** 发起等待的线程 id。 */
  sender_thread_id: string;
  /** 当前等待调用 id。 */
  call_id: string;
  /** 老语料里出现的状态映射。 */
  statuses?: JsonObject;
  /** 新语料里出现的 agent 状态列表。 */
  agent_statuses?: JsonValue[];
}

/** 已建模的 `event_msg.context_compacted` payload。 */
export interface RawContextCompactedEventMsg {
  knownSubtype: true;
  type: "context_compacted";
}

/** 已建模的 `event_msg.collab_agent_spawn_end` payload。 */
export interface RawCollabAgentSpawnEndEventMsg {
  knownSubtype: true;
  type: "collab_agent_spawn_end";
  call_id: string;
  sender_thread_id: string;
  new_thread_id: string | null;
  new_agent_nickname?: string;
  new_agent_role?: string;
  prompt: string;
  model: string;
  reasoning_effort: string;
  status: string;
}

/** 已建模的 `event_msg.error` payload。 */
export interface RawErrorEventMsg {
  knownSubtype: true;
  type: "error";
  message: string;
  codex_error_info?: string;
}

/** 已建模的 `event_msg.collab_agent_interaction_end` payload。 */
export interface RawCollabAgentInteractionEndEventMsg {
  knownSubtype: true;
  type: "collab_agent_interaction_end";
  call_id: string;
  sender_thread_id: string;
  receiver_thread_id: string;
  receiver_agent_nickname: string;
  receiver_agent_role: string;
  prompt: string;
  status: JsonValue;
}

/** 已建模的 `event_msg.collab_close_end` payload。 */
export interface RawCollabCloseEndEventMsg {
  knownSubtype: true;
  type: "collab_close_end";
  call_id: string;
  sender_thread_id: string;
  receiver_thread_id: string;
  receiver_agent_nickname: string;
  receiver_agent_role: string;
  status: JsonValue;
}

/** 已建模的 `event_msg.view_image_tool_call` payload。 */
export interface RawViewImageToolCallEventMsg {
  knownSubtype: true;
  type: "view_image_tool_call";
  call_id: string;
  path: string;
}

/** 已建模的 `event_msg.entered_review_mode` payload。 */
export interface RawEnteredReviewModeEventMsg {
  knownSubtype: true;
  type: "entered_review_mode";
  target: EventMsgReviewTarget;
  user_facing_hint: string;
}

/** 已建模的 `event_msg.exited_review_mode` payload。 */
export interface RawExitedReviewModeEventMsg {
  knownSubtype: true;
  type: "exited_review_mode";
  review_output: JsonValue;
}

/** 尚未建模的 `event_msg` subtype。 */
export interface UnknownEventMsgPayload {
  /** 标记当前 payload 尚未进入已知 subtype 集合。 */
  knownSubtype: false;
  /** 当前未知 subtype 的原始类型字符串。 */
  type: string;
  /** 保留原始 payload 形状以支持后续收敛。 */
  rawPayload: JsonObject;
}

/** `event_msg` 原始 payload 的当前建模集合。 */
export type RawEventMsgPayload =
  | RawTaskStartedEventMsg
  | RawUserMessageEventMsg
  | RawAgentMessageEventMsg
  | RawTokenCountEventMsg
  | RawTaskCompleteEventMsg
  | RawExecCommandEndEventMsg
  | RawPatchApplyEndEventMsg
  | RawTurnAbortedEventMsg
  | RawWebSearchEndEventMsg
  | RawAgentReasoningEventMsg
  | RawCollabWaitingEndEventMsg
  | RawContextCompactedEventMsg
  | RawCollabAgentSpawnEndEventMsg
  | RawErrorEventMsg
  | RawCollabAgentInteractionEndEventMsg
  | RawCollabCloseEndEventMsg
  | RawViewImageToolCallEventMsg
  | RawEnteredReviewModeEventMsg
  | RawExitedReviewModeEventMsg
  | UnknownEventMsgPayload;
