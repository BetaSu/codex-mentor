import type { JsonObject } from "./common.js";

/** `turn_context.sandbox_policy` 为 `danger-full-access` 时的形状。 */
export interface DangerFullAccessSandboxPolicy {
  /** sandbox 类型，表示当前 turn 允许完全文件系统访问。 */
  type: "danger-full-access";
}

/** `turn_context.sandbox_policy` 为 `workspace-write` 时的形状。 */
export interface WorkspaceWriteSandboxPolicy {
  /** sandbox 类型，表示当前 turn 仅允许工作区写入。 */
  type: "workspace-write";
  /** 允许额外写入的根路径列表。 */
  writable_roots: string[];
  /** 当前 turn 是否允许网络访问。 */
  network_access: boolean;
  /** 是否排除 `TMPDIR` 环境变量路径，仅基于当前语料观察。 */
  exclude_tmpdir_env_var: boolean;
  /** 是否排除 `/tmp`，仅基于当前语料观察。 */
  exclude_slash_tmp: boolean;
}

/** `turn_context.collaboration_mode.settings` 的当前观察形状。 */
export interface TurnContextCollaborationSettings {
  /** 当前协作模式锁定的模型名。 */
  model: string;
  /** 当前协作模式锁定的推理强度；旧语料里可能为 `null`。 */
  reasoning_effort: string | null;
  /** 当前协作模式附带的开发者指令，可能为 `null`。 */
  developer_instructions: string | null;
}

/** `turn_context.collaboration_mode` 的当前观察形状。 */
export interface TurnContextCollaborationMode {
  /** 当前协作模式名称，例如 `default`。 */
  mode: string;
  /** 当前协作模式附带的设置对象。 */
  settings: TurnContextCollaborationSettings;
}

/** `turn_context.truncation_policy` 的当前观察形状。 */
export interface TurnContextTruncationPolicy {
  /** 截断策略模式，例如 `tokens`。 */
  mode: string;
  /** 当前截断上限。 */
  limit: number;
}

/** `turn_context` 的原始 payload。 */
export interface RawTurnContextPayload {
  /** 当前 turn 的唯一 id。 */
  turn_id: string;
  /** 当前 trace id，在部分旧语料中可能缺失。 */
  trace_id?: string;
  /** 当前 turn 的工作目录。 */
  cwd: string;
  /** 当前 turn 视角下的日期字符串。 */
  current_date: string;
  /** 当前 turn 使用的时区。 */
  timezone: string;
  /** 当前审批策略。 */
  approval_policy: string;
  /** 当前 sandbox 策略。 */
  sandbox_policy: DangerFullAccessSandboxPolicy | WorkspaceWriteSandboxPolicy;
  /** 当前 turn 使用的模型。 */
  model: string;
  /** 当前 turn 使用的人格配置名。 */
  personality: string;
  /** 当前 turn 的协作模式。 */
  collaboration_mode: TurnContextCollaborationMode;
  /** 当前 turn 是否启用 realtime。 */
  realtime_active: boolean;
  /** 当前 turn 使用的推理强度；旧语料里可能缺失。 */
  effort?: string;
  /** 当前 turn 的摘要状态。 */
  summary: string;
  /** 当前 turn 可见的用户指令拼接文本。 */
  user_instructions: string;
  /** desktop 语料里还可能出现一份顶层开发者指令串。 */
  developer_instructions?: string;
  /** 当模型被要求输出结构化 JSON 时，turn 里会附带最终输出的 JSON Schema。 */
  final_output_json_schema?: JsonObject;
  /** 当前 turn 的截断策略。 */
  truncation_policy: TurnContextTruncationPolicy;
}
