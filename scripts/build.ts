/**
 * Bundles the extension with esbuild into `dist/extension.cjs`, and the
 * dashboard webview (React and Tailwind) into `dist/webview/`.
 *
 * Usage: npm run build -- [options]
 *
 * Options:
 *
 * - --minify: Minify the output (used by `vscode:prepublish`)
 * - --watch: Rebuild when a source file changes
 */

import type { BuildOptions } from "esbuild";
import { execFileSync, spawn } from "child_process";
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

/** The dashboard: React code for a webview, which runs in a browser. */
const webviewOptions: BuildOptions = {
  absWorkingDir: root,
  entryPoints: ["webview/Main.tsx"],
  outfile: "dist/webview/main.js",
  bundle: true,
  format: "iife",
  platform: "browser",
  target: "es2022",
  jsx: "automatic",
  tsconfig: "webview/tsconfig.json",
  define: { "process.env.NODE_ENV": isMinify ? '"production"' : '"development"' },
  minify: isMinify,
  sourcemap: !isMinify,
  logLevel: "info",
};

const tailwindArguments = [
  "-i",
  "webview/styles.css",
  "-o",
  "dist/webview/main.css",
  ...(isMinify ? ["--minify"] : []),
];
const tailwindBinary = `${root}node_modules/.bin/tailwindcss`;

rmSync(`${root}dist`, { recursive: true, force: true });

if (isWatch) {
  const watchContext = await context(options);
  const webviewContext = await context(webviewOptions);
  await Promise.all([watchContext.watch(), webviewContext.watch()]);
  // Tailwind builds once and then keeps watching
  const tailwind = spawn(tailwindBinary, [...tailwindArguments, "--watch"], {
    cwd: root,
    stdio: "inherit",
  });
  process.on("exit", () => tailwind.kill());
  console.log("Watching for changes...");
} else {
  await Promise.all([build(options), build(webviewOptions)]);
  execFileSync(tailwindBinary, tailwindArguments, {
    cwd: root,
    stdio: "inherit",
  });
}
