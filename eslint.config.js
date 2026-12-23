import { baseConfig } from "@ostermann/eslint-config";
import { reactConfig } from "@ostermann/eslint-config/react";
import { defineConfig, globalIgnores } from "eslint/config";
import checkFilePlugin from "eslint-plugin-check-file";
import simpleImportSortPlugin from "eslint-plugin-simple-import-sort";
import tsdocPlugin from "eslint-plugin-tsdoc";

export default defineConfig(
  globalIgnores([
    "node_modules",
    "scripts",
    "dist",
    ".claude",
    ".vscode-test",
    "*.vsix",
    "test/fixtures",
  ]),
  {
    extends: [baseConfig, reactConfig],
  },
  {
    // VS Code extensions are not importable packages
    files: ["**/package.json"],
    rules: {
      "package-json/require-exports": "off",
    },
  },
  {
    // Config files have to use a default export
    files: ["vitest.config.ts"],
    rules: {
      "import/no-default-export": "off",
    },
  },
  {
    plugins: {
      tsdoc: tsdocPlugin,
      "simple-import-sort": simpleImportSortPlugin,
      "check-file": checkFilePlugin,
    },
    files: ["**/*.ts"],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
);
