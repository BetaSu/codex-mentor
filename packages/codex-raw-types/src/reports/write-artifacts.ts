import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import type { CorpusScanResult } from "../corpus/scan-result.js";

export async function writeArtifacts(
  result: CorpusScanResult,
  artifactsDir: string,
): Promise<void> {
  await mkdir(artifactsDir, { recursive: true });

  await Promise.all([
    writeJson(path.join(artifactsDir, "coverage-summary.json"), {
      totalFilesDiscovered: result.totalFilesDiscovered,
      totalFilesScanned: result.totalFilesScanned,
      totalLinesScanned: result.totalLinesScanned,
      totalMalformedJsonLines: result.totalMalformedJsonLines,
      totalKnownEventLines: result.totalKnownEventLines,
      totalUnknownEventTypeLines: result.totalUnknownEventTypeLines,
      totalUnknownSubtypeLines: result.totalUnknownSubtypeLines,
      totalUnknownFieldPathOccurrences: result.totalUnknownFieldPathOccurrences,
      totalUnknownShapeVariantOccurrences:
        result.totalUnknownShapeVariantOccurrences,
    }),
    writeJson(
      path.join(artifactsDir, "json-parse-errors.json"),
      result.malformedJsonLines,
    ),
    writeJson(
      path.join(artifactsDir, "unknown-event-types.json"),
      result.unknownEventTypes,
    ),
    writeJson(
      path.join(artifactsDir, "unknown-subtypes.json"),
      result.unknownSubtypes,
    ),
    writeJson(
      path.join(artifactsDir, "unknown-field-paths.json"),
      result.unknownFieldPaths,
    ),
    writeJson(path.join(artifactsDir, "shape-variants.json"), result.shapeVariants),
  ]);
}

async function writeJson(filePath: string, value: unknown): Promise<void> {
  await writeFile(filePath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}
