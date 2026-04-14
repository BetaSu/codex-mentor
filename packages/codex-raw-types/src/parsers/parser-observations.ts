/** 运行时遇到的未知字段路径。 */
export interface UnknownFieldPathObservation {
  /** 未知字段的完整路径。 */
  fieldPath: string;
  /** 该字段对应值的运行时类型摘要。 */
  observedValueKind: string;
  /** 该字段对应值的简短预览。 */
  sampleValuePreview: string;
}

/** 运行时遇到的已知字段形状不匹配。 */
export interface ShapeVariantObservation {
  /** 发生形状偏差的字段路径。 */
  fieldPath: string;
  /** 当前维护类型期望的形状摘要。 */
  expectedShapeSummary: string;
  /** 运行时实际观察到的形状摘要。 */
  observedShapeSummary: string;
  /** 运行时值的简短预览。 */
  sampleValuePreview: string;
}

/** 单次 parser 产出的观测集合。 */
export interface ParserObservations {
  /** 当前 payload 中多出来的未知字段。 */
  unknownFieldPaths: UnknownFieldPathObservation[];
  /** 当前 payload 中已知字段的形状偏差。 */
  shapeVariants: ShapeVariantObservation[];
}

export function emptyParserObservations(): ParserObservations {
  return {
    unknownFieldPaths: [],
    shapeVariants: [],
  };
}

export function mergeParserObservations(
  ...items: ParserObservations[]
): ParserObservations {
  return items.reduce<ParserObservations>(
    (merged, item) => ({
      unknownFieldPaths: merged.unknownFieldPaths.concat(item.unknownFieldPaths),
      shapeVariants: merged.shapeVariants.concat(item.shapeVariants),
    }),
    emptyParserObservations(),
  );
}
