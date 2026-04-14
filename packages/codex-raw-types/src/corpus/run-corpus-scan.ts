import { createReadStream } from "node:fs";
import { access } from "node:fs/promises";
import path from "node:path";
import readline from "node:readline";
import { fileURLToPath } from "node:url";
import { findSessionFiles } from "../discovery/find-session-files.js";
import { parseSessionFileMetadata } from "../file-metadata/parse-session-file-metadata.js";
import { parseEventMsg } from "../parsers/parse-event-msg.js";
import { parseJsonlLine } from "../parsers/parse-jsonl-line.js";
import type { ParserObservations } from "../parsers/parser-observations.js";
import { parseResponseItem } from "../parsers/parse-response-item.js";
import { parseSessionMeta } from "../parsers/parse-session-meta.js";
import { parseTopLevelEvent } from "../parsers/parse-top-level-event.js";
import { parseTurnContext } from "../parsers/parse-turn-context.js";
import { createEmptyCorpusScanResult, type CorpusScanResult } from "./scan-result.js";
import { writeArtifacts } from "../reports/write-artifacts.js";
import type {
  ShapeVariantRecord,
  UnknownFieldPathRecord,
} from "../reports/report-types.js";
import { isJsonObject } from "../raw-types/common.js";

export interface RunCorpusScanOptions {
  sessionsRoot: string;
  artifactsDir?: string;
}

const MONOREPO_ROOT = path.resolve(
  fileURLToPath(new URL("../../../../", import.meta.url)),
);

export async function runCorpusScan(
  options: RunCorpusScanOptions,
): Promise<CorpusScanResult> {
  const sessionsRoot = options.sessionsRoot;
  const artifactsDir = options.artifactsDir ?? path.join(MONOREPO_ROOT, "artifacts");
  const result = createEmptyCorpusScanResult();

  await access(sessionsRoot);

  const sessionFiles = await findSessionFiles(sessionsRoot);
  result.totalFilesDiscovered = sessionFiles.length;

  for (const filePath of sessionFiles) {
    parseSessionFileMetadata(filePath);
    result.totalFilesScanned += 1;

    const lineReader = readline.createInterface({
      input: createReadStream(filePath, { encoding: "utf8" }),
      crlfDelay: Infinity,
    });

    let lineNumber = 0;

    for await (const rawLine of lineReader) {
      lineNumber += 1;
      result.totalLinesScanned += 1;

      const parsedLine = parseJsonlLine(filePath, lineNumber, rawLine);

      if (!parsedLine.ok) {
        result.totalMalformedJsonLines += 1;
        result.malformedJsonLines.push(parsedLine.error);
        continue;
      }

      const parsedEvent = parseTopLevelEvent(parsedLine.value);

      if (!parsedEvent.ok) {
        result.totalMalformedJsonLines += 1;
        result.malformedJsonLines.push({
          filePath,
          lineNumber,
          rawLinePreview: rawLine.slice(0, 200),
          errorMessage: parsedEvent.error.message,
        });
        continue;
      }

      if (parsedEvent.event.kind === "unknown") {
        result.totalUnknownEventTypeLines += 1;
        result.unknownEventTypes.push({
          filePath,
          lineNumber,
          topLevelType: parsedEvent.event.type,
          rawValueKind: typeof parsedEvent.event.type,
        });
        continue;
      }

      result.totalKnownEventLines += 1;

      if (!isJsonObject(parsedEvent.event.payload)) {
        recordShapeVariant(
          result,
          {
            filePath,
            lineNumber,
            topLevelType: parsedEvent.event.type,
            subtype: null,
            fieldPath: "payload",
            expectedShapeSummary: "object",
            observedShapeSummary: Array.isArray(parsedEvent.event.payload)
              ? "array"
              : typeof parsedEvent.event.payload,
            sampleValuePreview: JSON.stringify(parsedEvent.event.payload).slice(0, 200),
          },
        );
        continue;
      }

      switch (parsedEvent.event.type) {
        case "session_meta": {
          const family = parseSessionMeta(parsedEvent.event.payload);
          handleKnownFamilyResult(
            result,
            filePath,
            lineNumber,
            "session_meta",
            null,
            family,
          );
          break;
        }
        case "turn_context": {
          const family = parseTurnContext(parsedEvent.event.payload);
          handleKnownFamilyResult(
            result,
            filePath,
            lineNumber,
            "turn_context",
            null,
            family,
          );
          break;
        }
        case "event_msg": {
          const family = parseEventMsg(parsedEvent.event.payload);

          if (family.ok && !family.payload.knownSubtype) {
            result.totalUnknownSubtypeLines += 1;
            result.unknownSubtypes.push({
              filePath,
              lineNumber,
              topLevelType: "event_msg",
              subtypeDiscriminatorPath: "payload.type",
              subtypeValue: family.payload.type,
            });
            break;
          }

          handleKnownFamilyResult(
            result,
            filePath,
            lineNumber,
            "event_msg",
            family.ok ? family.payload.type : null,
            family,
          );
          break;
        }
        case "response_item": {
          const family = parseResponseItem(parsedEvent.event.payload);

          if (family.ok && !family.payload.knownSubtype) {
            result.totalUnknownSubtypeLines += 1;
            result.unknownSubtypes.push({
              filePath,
              lineNumber,
              topLevelType: "response_item",
              subtypeDiscriminatorPath: "payload.type",
              subtypeValue: family.payload.type,
            });
            break;
          }

          handleKnownFamilyResult(
            result,
            filePath,
            lineNumber,
            "response_item",
            family.ok ? family.payload.type : null,
            family,
          );
          break;
        }
      }
    }
  }

  await writeArtifacts(result, artifactsDir);

  return result;
}

type FamilyParseResult =
  | ({ ok: true } & ParserObservations)
  | ({ ok: false; error: { message: string } } & ParserObservations);

function handleKnownFamilyResult(
  result: CorpusScanResult,
  filePath: string,
  lineNumber: number,
  topLevelType: "session_meta" | "turn_context" | "event_msg" | "response_item",
  subtype: string | null,
  family: FamilyParseResult,
): void {
  recordParserObservations(result, filePath, lineNumber, topLevelType, subtype, family);
}

function recordParserObservations(
  result: CorpusScanResult,
  filePath: string,
  lineNumber: number,
  topLevelType: "session_meta" | "turn_context" | "event_msg" | "response_item",
  subtype: string | null,
  observations: ParserObservations,
): void {
  for (const unknownFieldPath of observations.unknownFieldPaths) {
    result.totalUnknownFieldPathOccurrences += 1;
    result.unknownFieldPaths.push({
      filePath,
      lineNumber,
      topLevelType,
      subtype,
      fieldPath: unknownFieldPath.fieldPath,
      observedValueKind: unknownFieldPath.observedValueKind,
      sampleValuePreview: unknownFieldPath.sampleValuePreview,
    } satisfies UnknownFieldPathRecord);
  }

  for (const shapeVariant of observations.shapeVariants) {
    recordShapeVariant(result, {
      filePath,
      lineNumber,
      topLevelType,
      subtype,
      fieldPath: shapeVariant.fieldPath,
      expectedShapeSummary: shapeVariant.expectedShapeSummary,
      observedShapeSummary: shapeVariant.observedShapeSummary,
      sampleValuePreview: shapeVariant.sampleValuePreview,
    });
  }
}

function recordShapeVariant(
  result: CorpusScanResult,
  record: ShapeVariantRecord,
): void {
  result.totalUnknownShapeVariantOccurrences += 1;
  result.shapeVariants.push(record);
}
