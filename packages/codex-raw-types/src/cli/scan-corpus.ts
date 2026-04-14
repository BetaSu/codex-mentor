import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runCorpusScan } from "../corpus/run-corpus-scan.js";

const monorepoRoot = path.resolve(
  fileURLToPath(new URL("../../../../", import.meta.url)),
);
const defaultSessionsRoot = path.join(os.homedir(), ".codex", "sessions");
const rootOverride = process.argv[2];

const result = await runCorpusScan({
  sessionsRoot: rootOverride ?? defaultSessionsRoot,
  artifactsDir: path.join(monorepoRoot, "artifacts"),
});

console.log(
  [
    `files=${result.totalFilesScanned}/${result.totalFilesDiscovered}`,
    `lines=${result.totalLinesScanned}`,
    `malformed=${result.totalMalformedJsonLines}`,
    `unknownEvents=${result.totalUnknownEventTypeLines}`,
    `unknownSubtypes=${result.totalUnknownSubtypeLines}`,
    `unknownFields=${result.totalUnknownFieldPathOccurrences}`,
    `shapeVariants=${result.totalUnknownShapeVariantOccurrences}`,
  ].join(" "),
);
