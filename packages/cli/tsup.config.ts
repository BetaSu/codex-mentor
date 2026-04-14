import { defineConfig } from "tsup";

export default defineConfig({
  entry: {
    index: "src/index.ts",
    "codex-mentor": "src/cli/codex-mentor.ts",
    "codex-mentor-sync": "src/cli/codex-mentor-sync.ts",
  },
  bundle: true,
  clean: true,
  dts: true,
  format: ["esm"],
  minify: false,
  noExternal: [/^@codex-mentor\//],
  outDir: "dist",
  platform: "node",
  sourcemap: false,
  splitting: false,
  target: "node22",
  treeshake: true,
});
