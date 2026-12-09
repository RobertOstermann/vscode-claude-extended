/**
 * Writes `l10n/bundle.l10n.json` (the English source of the strings in the
 * code) from the `vscode.l10n.t()` calls in `src`.
 *
 * Usage: npm run codegen:translations
 *
 * Run it after adding, changing, or removing a string in the code. Then run
 * `npm run codegen:translations:generate` to fill in the other locales.
 */

import chalk from "chalk";
import path from "path";

import { extractMessages, ROOT, targets, writeMessages } from "./shared";

const { messages, problems } = extractMessages();

if (problems.length > 0) {
  for (const problem of problems) {
    console.error(chalk.red(`${problem.location}: ${problem.message}`));
  }
  process.exit(1);
}

const bundle = targets.find((target) => target.name === "bundle")!;
writeMessages(
  bundle.source,
  Object.fromEntries(messages.map((message) => [message, message])),
);

console.log(
  chalk.green.bold("Strings:"),
  chalk.grey(`${messages.length} -> ${path.relative(ROOT, bundle.source)}`),
);
