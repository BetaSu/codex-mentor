/** 语料覆盖率汇总。 */
export interface CoverageSummaryReport {
  /** 发现到的 session 文件总数。 */
  totalFilesDiscovered: number;
  /** 实际完成扫描的文件总数。 */
  totalFilesScanned: number;
  /** 扫描过的 JSONL 行总数。 */
  totalLinesScanned: number;
  /** JSON 解析失败的行总数。 */
  totalMalformedJsonLines: number;
  /** 顶层事件类型已知的行总数。 */
  totalKnownEventLines: number;
  /** 顶层事件类型未知的行总数。 */
  totalUnknownEventTypeLines: number;
  /** 已知顶层事件里 subtype 未建模的行总数。 */
  totalUnknownSubtypeLines: number;
  /** 未知字段路径出现次数总数。 */
  totalUnknownFieldPathOccurrences: number;
  /** 已知字段形状偏差出现次数总数。 */
  totalUnknownShapeVariantOccurrences: number;
}

/** JSON 解析失败记录。 */
export interface JsonParseErrorRecord {
  /** 错误所在文件路径。 */
  filePath: string;
  /** 错误所在 1-based 行号。 */
  lineNumber: number;
  /** 原始行文本的简短预览。 */
  rawLinePreview: string;
  /** 解析错误消息。 */
  errorMessage: string;
}

/** 未知顶层事件类型记录。 */
export interface UnknownEventTypeRecord {
  /** 错误所在文件路径。 */
  filePath: string;
  /** 错误所在 1-based 行号。 */
  lineNumber: number;
  /** 观察到的顶层事件类型字符串。 */
  topLevelType: string;
  /** 顶层类型值的运行时类型摘要。 */
  rawValueKind: string;
}

/** 未知 subtype 记录。 */
export interface UnknownSubtypeRecord {
  /** 错误所在文件路径。 */
  filePath: string;
  /** 错误所在 1-based 行号。 */
  lineNumber: number;
  /** 顶层事件类型。 */
  topLevelType: string;
  /** subtype 判别字段路径，当前阶段固定为 `payload.type`。 */
  subtypeDiscriminatorPath: string;
  /** 观察到的未知 subtype 值。 */
  subtypeValue: string;
}

/** 未知字段路径记录。 */
export interface UnknownFieldPathRecord {
  /** 错误所在文件路径。 */
  filePath: string;
  /** 错误所在 1-based 行号。 */
  lineNumber: number;
  /** 顶层事件类型。 */
  topLevelType: string;
  /** 已知 subtype 名；如果当前尚无 subtype，则为 `null`。 */
  subtype: string | null;
  /** 未知字段路径。 */
  fieldPath: string;
  /** 观察到的运行时类型摘要。 */
  observedValueKind: string;
  /** 观察到的值预览。 */
  sampleValuePreview: string;
}

/** 已知字段形状偏差记录。 */
export interface ShapeVariantRecord {
  /** 错误所在文件路径。 */
  filePath: string;
  /** 错误所在 1-based 行号。 */
  lineNumber: number;
  /** 顶层事件类型。 */
  topLevelType: string;
  /** 已知 subtype 名；如果当前尚无 subtype，则为 `null`。 */
  subtype: string | null;
  /** 发生形状偏差的字段路径。 */
  fieldPath: string;
  /** 当前维护类型期望的形状摘要。 */
  expectedShapeSummary: string;
  /** 运行时观察到的形状摘要。 */
  observedShapeSummary: string;
  /** 观察到的值预览。 */
  sampleValuePreview: string;
}
