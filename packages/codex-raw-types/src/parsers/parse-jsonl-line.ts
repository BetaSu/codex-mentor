import { isJsonObject, type JsonObject } from "../raw-types/common.js";

/** 单行 JSONL 解析失败时的上下文。 */
export interface MalformedJsonlLine {
  /** 发生错误的文件路径。 */
  filePath: string;
  /** 发生错误的 1-based 行号。 */
  lineNumber: number;
  /** 原始行文本的预览片段。 */
  rawLinePreview: string;
  /** JSON 解析或形状校验的错误信息。 */
  errorMessage: string;
}

/** JSONL 单行解析结果。 */
export type ParseJsonlLineResult =
  | {
      ok: true;
      value: JsonObject;
    }
  | {
      ok: false;
      error: MalformedJsonlLine;
    };

export function parseJsonlLine(
  filePath: string,
  lineNumber: number,
  rawLine: string,
): ParseJsonlLineResult {
  try {
    const parsed = JSON.parse(rawLine) as unknown;

    if (!isJsonObject(parsed)) {
      return {
        ok: false,
        error: {
          filePath,
          lineNumber,
          rawLinePreview: rawLine.slice(0, 200),
          errorMessage: "Expected top-level JSON object",
        },
      };
    }

    return { ok: true, value: parsed };
  } catch (error) {
    return {
      ok: false,
      error: {
        filePath,
        lineNumber,
        rawLinePreview: rawLine.slice(0, 200),
        errorMessage:
          error instanceof Error ? error.message : "Unknown JSON parse error",
      },
    };
  }
}
