import { readFile } from "node:fs/promises";

export interface CompleteJsonlSnapshot {
  completeLines: string[];
  trailingFragment: string;
}

export async function readCompleteJsonlSnapshot(
  filePath: string,
): Promise<CompleteJsonlSnapshot> {
  const rawContents = await readFile(filePath, "utf8");
  const parts = rawContents.split("\n");

  if (rawContents.endsWith("\n")) {
    return {
      completeLines: parts.slice(0, -1),
      trailingFragment: "",
    };
  }

  return {
    completeLines: parts.slice(0, -1),
    trailingFragment: parts.at(-1) ?? "",
  };
}
