import type { JsonObject, JsonValue } from "./common.js";

/** `session_meta.base_instructions` 的当前观察形状。 */
export interface SessionMetaBaseInstructions {
  /** 当前 session 启动时注入的基础指令原文。 */
  text: string;
}

/** `session_meta.source.subagent.thread_spawn` 的当前观察形状。 */
export interface SessionMetaThreadSpawn {
  /** 父线程 id，用于表示当前 session 是从哪个线程分叉而来。 */
  parent_thread_id: string;
  /** 当前 subagent 相对父线程的嵌套深度。 */
  depth: number;
  /** 当前本地观察里可能为空的 agent 路径提示。 */
  agent_path?: string | null;
  /** 当前 subagent 的昵称。 */
  agent_nickname?: string;
  /** 当前 subagent 的角色名称。 */
  agent_role?: string;
}

/** `session_meta.source.subagent` 的当前观察形状。 */
export interface SessionMetaSubagentSource {
  /** 当前 subagent 的线程派生信息。 */
  thread_spawn?: SessionMetaThreadSpawn;
  /** 旧语料里观察到的 job 标识字段。 */
  other?: string;
}

/** `session_meta.source` 为对象时的当前观察形状。 */
export interface SessionMetaObjectSource {
  /** 当前 source 表示该 session 由 subagent 派生；旧语料里也观察到字符串标记。 */
  subagent?: SessionMetaSubagentSource | string;
}

/** `session_meta.dynamic_tools[]` 的当前观察形状。 */
export interface SessionMetaDynamicTool extends JsonObject {
  /** 当前阶段保留动态工具对象的原始形状。 */
  [key: string]: JsonValue;
}

/** `session_meta.git` 的当前观察形状。 */
export interface SessionMetaGit {
  /** 当前 session 启动时所在 git 提交哈希，部分语料里缺失。 */
  commit_hash?: string;
  /** 当前 session 启动时所在 git 分支，部分语料里缺失。 */
  branch?: string;
  /** 当前 session 启动时观察到的仓库远程地址，部分语料里缺失。 */
  repository_url?: string;
}

/** `session_meta` 的原始 payload。 */
export interface RawSessionMetaPayload {
  /** 当前 session 的唯一 id。 */
  id: string;
  /** 当前 session 的父 session id，仅在分叉线程时出现。 */
  forked_from_id?: string;
  /** 当前 session 创建时间的原始时间戳。 */
  timestamp: string;
  /** 当前 session 工作目录，是后续项目归组的主信号。 */
  cwd: string;
  /** 当前 session 的启动来源标识。 */
  originator: string;
  /** 启动该 session 的 CLI 版本。 */
  cli_version: string;
  /** 当前 session 的 source，已观察到既可能是简单字符串，也可能是 subagent 对象。 */
  source: string | SessionMetaObjectSource;
  /** 当前 agent 的昵称，仅在部分 session 中出现。 */
  agent_nickname?: string;
  /** 当前 agent 的角色，仅在部分 session 中出现。 */
  agent_role?: string;
  /** 当前 session 的模型提供方，仅基于本地语料观察。 */
  model_provider?: string;
  /** 当前 session 的基础指令块，仅基于本地语料观察。 */
  base_instructions?: SessionMetaBaseInstructions;
  /** 当前 session 关联的 git 元数据，仅在部分语料中出现。 */
  git?: SessionMetaGit;
  /** 当前 desktop 语料里可出现动态工具列表。 */
  dynamic_tools?: SessionMetaDynamicTool[];
}
