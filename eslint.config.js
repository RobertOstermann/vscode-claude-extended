import { baseConfig } from "@ostermann/config/eslint";
import { reactConfig } from "@ostermann/config/eslint/react";
import { defineConfig, globalIgnores } from "eslint/config";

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
    files: ["**/*.ts"],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
);
