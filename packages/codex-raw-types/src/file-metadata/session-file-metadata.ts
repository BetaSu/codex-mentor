/** 单个 Codex session 文件的文件系统元数据。 */
export interface SessionFileMetadata {
  /** 原始 session 文件的绝对路径。 */
  absolutePath: string;
  /** 相对于 `~/.codex/sessions` 的路径。 */
  relativePath: string;
  /** session 文件名，例如 `rollout-...jsonl`。 */
  fileName: string;
  /** 来自目录层级的年份片段，例如 `2026`。 */
  directoryYear: string;
  /** 来自目录层级的月份片段，例如 `04`。 */
  directoryMonth: string;
  /** 来自目录层级的日期片段，例如 `06`。 */
  directoryDay: string;
  /** 从文件名提取出的 rollout 时间段。 */
  rolloutTimestampPart: string | null;
  /** 从文件名提取出的 id 样式后缀。 */
  fileSessionIdHint: string | null;
  /** 从 rollout 时间段导出的文件分组键。 */
  fileGroupKey: string | null;
}
