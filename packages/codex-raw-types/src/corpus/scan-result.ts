import type {
  CoverageSummaryReport,
  JsonParseErrorRecord,
  ShapeVariantRecord,
  UnknownEventTypeRecord,
  UnknownFieldPathRecord,
  UnknownSubtypeRecord,
} from "../reports/report-types.js";

/** 单次语料扫描的完整结果。 */
export interface CorpusScanResult extends CoverageSummaryReport {
  /** 本次扫描收集到的 JSON 解析失败记录。 */
  malformedJsonLines: JsonParseErrorRecord[];
  /** 本次扫描收集到的未知顶层事件类型记录。 */
  unknownEventTypes: UnknownEventTypeRecord[];
  /** 本次扫描收集到的未知 subtype 记录。 */
  unknownSubtypes: UnknownSubtypeRecord[];
  /** 本次扫描收集到的未知字段路径记录。 */
  unknownFieldPaths: UnknownFieldPathRecord[];
  /** 本次扫描收集到的形状偏差记录。 */
  shapeVariants: ShapeVariantRecord[];
}

export function createEmptyCorpusScanResult(): CorpusScanResult {
  return {
    totalFilesDiscovered: 0,
    totalFilesScanned: 0,
    totalLinesScanned: 0,
    totalMalformedJsonLines: 0,
    totalKnownEventLines: 0,
    totalUnknownEventTypeLines: 0,
    totalUnknownSubtypeLines: 0,
    totalUnknownFieldPathOccurrences: 0,
    totalUnknownShapeVariantOccurrences: 0,
    malformedJsonLines: [],
    unknownEventTypes: [],
    unknownSubtypes: [],
    unknownFieldPaths: [],
    shapeVariants: [],
  };
}
