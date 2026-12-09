/**
 * Bundles the extension with esbuild into `dist/extension.cjs`.
 *
 * Usage: npm run build -- [options]
 *
 * Options:
 *
 * - --minify: Minify the output (used by `vscode:prepublish`)
 * - --watch: Rebuild when a source file changes
 */

import type { BuildOptions } from "esbuild";
import { build, context } from "esbuild";
import { rmSync } from "fs";
import { fileURLToPath } from "url";

const root = fileURLToPath(new URL("..", import.meta.url));
const isMinify = process.argv.includes("--minify");
const isWatch = process.argv.includes("--watch");

const options: BuildOptions = {
  absWorkingDir: root,
  entryPoints: ["src/extension.ts"],
  // `.cjs`, because package.json says `"type": "module"` (for the scripts), and
  // VS Code needs CommonJS. With `.js` the extension fails to load.
  outfile: "dist/extension.cjs",
  bundle: true,
  // The extension host provides `vscode`
  external: ["vscode"],
  format: "cjs",
  platform: "node",
  target: "node20",
  minify: isMinify,
  sourcemap: !isMinify,
  logLevel: "info",
};

rmSync(`${root}dist`, { recursive: true, force: true });

if (isWatch) {
  const watchContext = await context(options);
  await watchContext.watch();
  console.log("Watching for changes...");
} else {
  await build(options);
}
