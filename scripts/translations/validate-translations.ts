/**
 * Checks the translation files. Fails when:
 *
 * - `l10n/bundle.l10n.json` is not up to date with the `vscode.l10n.t()` calls in
 *   `src` (run `npm run codegen:translations`).
 * - A `vscode.l10n.t()` message is not a plain string.
 * - `package.json` uses a `%key%` that is not in `package.nls.json`, or
 *   `package.nls.json` has a key nothing uses.
 * - A locale file is missing keys, has keys English does not have, or has an
 *   empty value (run `npm run codegen:translations:generate`).
 * - A translation changes a placeholder (`{0}`), a theme icon (`$(warning)`), or
 *   a command link (`(command:...)`) of the English text.
 *
 * Usage: npm run validate:translations
 */

import chalk from "chalk";
import fs from "fs";
import path from "path";

import {
  extractMessages,
  findLocales,
  findNlsReferences,
  readMessages,
  ROOT,
  targets,
} from "./shared";

const errors: string[] = [];
const fail = (message: string): number => errors.push(message);
const relative = (file: string): string => path.relative(ROOT, file);

/** The tokens a translation must keep as they are, sorted. */
const protectedTokens = (text: string): string[] =>
  (
    text.match(/\{\d+\}|\$\([\w~-]+\)|\(command:[^)\s]+\)|`[^`]*`/g) ?? []
  ).sort();

// 1. The bundle matches the code
const { messages, problems } = extractMessages();
for (const problem of problems) fail(`${problem.location}: ${problem.message}`);

const bundle = targets.find((target) => target.name === "bundle")!;
if (!fs.existsSync(bundle.source)) {
  fail(
    `${relative(bundle.source)} is missing. Run npm run codegen:translations`,
  );
} else {
  const inBundle = Object.keys(readMessages(bundle.source));
  const missing = messages.filter((message) => !inBundle.includes(message));
  const stale = inBundle.filter((message) => !messages.includes(message));
  if (missing.length > 0 || stale.length > 0) {
    fail(
      `${relative(bundle.source)} is out of date (${missing.length} missing, ${stale.length} stale). Run npm run codegen:translations`,
    );
  }
}

// 2. package.json and package.nls.json match
const nls = targets.find((target) => target.name === "nls")!;
const nlsKeys = Object.keys(readMessages(nls.source));
const references = findNlsReferences();
for (const key of references.filter(
  (reference) => !nlsKeys.includes(reference),
)) {
  fail(`package.json uses %${key}%, which is not in package.nls.json`);
}
for (const key of nlsKeys.filter(
  (candidate) => !references.includes(candidate),
)) {
  fail(`package.nls.json has "${key}", which package.json does not use`);
}

// 3. Every locale file matches English
let localeCount = 0;
for (const target of targets) {
  if (!fs.existsSync(target.source)) continue;
  const source = readMessages(target.source);

  for (const locale of findLocales(target)) {
    localeCount += 1;
    const file = relative(target.localeFile(locale));
    const translated = readMessages(target.localeFile(locale));

    const missing = Object.keys(source).filter((key) => !(key in translated));
    const extra = Object.keys(translated).filter((key) => !(key in source));
    if (missing.length > 0) {
      fail(
        `${file}: ${missing.length} missing keys. Run npm run codegen:translations:generate`,
      );
    }
    if (extra.length > 0) {
      fail(
        `${file}: ${extra.length} keys English does not have. Run npm run codegen:translations:generate`,
      );
    }

    for (const [key, value] of Object.entries(translated)) {
      const english = source[key];
      if (english === undefined) continue;
      if (value.trim() === "") {
        fail(`${file}: "${key}" is empty`);
      } else if (
        protectedTokens(english).join("\u0000") !==
        protectedTokens(value).join("\u0000")
      ) {
        fail(
          `${file}: "${key}" changes a placeholder, icon, link, or code span of the English text`,
        );
      }
    }
  }
}

if (errors.length > 0) {
  for (const error of errors) console.error(chalk.red("x"), error);
  console.error(chalk.red.bold(`\n${errors.length} translation problem(s).`));
  process.exit(1);
}

console.log(
  chalk.green("✔"),
  chalk.bold(
    `${messages.length} strings in code, ${nlsKeys.length} in package.json`,
  ),
  chalk.gray(`(English + ${localeCount} locale files)`),
);
