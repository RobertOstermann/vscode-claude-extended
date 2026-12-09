/**
 * Shared helpers for the translation scripts.
 *
 * VS Code has two translation mechanisms, and this project uses both:
 *
 * - `package.nls.json`: the strings of `package.json` (command titles, setting
 *   descriptions). `package.json` refers to them as `%key%`.
 * - `l10n/bundle.l10n.json`: the strings in the code, written as
 *   `vscode.l10n.t("English text")`. The English text is the key.
 *
 * English is the source. Other locales are `package.nls.<locale>.json` and
 * `l10n/bundle.l10n.<locale>.json`, with the same keys and translated values.
 */

import fs from "fs";
import path from "path";
import ts from "typescript";
import { fileURLToPath } from "url";

export const ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);

/** A flat map of keys to strings. */
export type Messages = Record<string, string>;

/** One family of translation files: an English source and its locale files. */
export type Target = {
  /** Short name, also used with `--namespace`. */
  name: "nls" | "bundle";
  /** The English source file. */
  source: string;
  /** The path of the file of a locale. */
  localeFile: (locale: string) => string;
  /** Matches the file name of a locale file, capturing the locale. */
  localePattern: RegExp;
  /** The folder the files are in. */
  dir: string;
};

export const targets: Target[] = [
  {
    name: "nls",
    source: path.join(ROOT, "package.nls.json"),
    localeFile: (locale) => path.join(ROOT, `package.nls.${locale}.json`),
    localePattern: /^package\.nls\.(.+)\.json$/,
    dir: ROOT,
  },
  {
    name: "bundle",
    source: path.join(ROOT, "l10n/bundle.l10n.json"),
    localeFile: (locale) => path.join(ROOT, `l10n/bundle.l10n.${locale}.json`),
    localePattern: /^bundle\.l10n\.(.+)\.json$/,
    dir: path.join(ROOT, "l10n"),
  },
];

/** The locales that have a file for a target. English is not included. */
export const findLocales = (target: Target): string[] => {
  if (!fs.existsSync(target.dir)) return [];
  return fs
    .readdirSync(target.dir)
    .map((file) => target.localePattern.exec(file)?.[1])
    .filter((locale): locale is string => locale !== undefined)
    .sort();
};

/** Every locale that has a file for any target. */
export const findAllLocales = (): string[] =>
  [...new Set(targets.flatMap(findLocales))].sort();

export const readMessages = (file: string): Messages =>
  JSON.parse(fs.readFileSync(file, "utf8")) as Messages;

export const writeMessages = (file: string, messages: Messages): void => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(messages, null, 2)}\n`);
};

/** A problem found while reading the source code. */
export type ExtractProblem = { location: string; message: string };

/**
 * Finds every `vscode.l10n.t("...")` call in `src` and returns the messages in
 * source order, without duplicates. A call whose message is not a plain string
 * cannot be translated, so it is reported as a problem.
 */
export const extractMessages = (): {
  messages: string[];
  problems: ExtractProblem[];
} => {
  const messages = new Set<string>();
  const problems: ExtractProblem[] = [];

  const files = fs
    .readdirSync(path.join(ROOT, "src"), {
      recursive: true,
      withFileTypes: true,
    })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".ts"))
    .map((entry) => path.join(entry.parentPath, entry.name))
    .sort();

  for (const file of files) {
    const sourceFile = ts.createSourceFile(
      file,
      fs.readFileSync(file, "utf8"),
      ts.ScriptTarget.Latest,
      true,
    );

    const visit = (node: ts.Node): void => {
      if (
        ts.isCallExpression(node) &&
        ts.isPropertyAccessExpression(node.expression) &&
        node.expression.name.text === "t" &&
        /(^|\.)l10n$/.test(node.expression.expression.getText(sourceFile))
      ) {
        const first = node.arguments[0];
        const { line } = sourceFile.getLineAndCharacterOfPosition(
          node.getStart(sourceFile),
        );
        const location = `${path.relative(ROOT, file)}:${line + 1}`;
        if (
          first &&
          (ts.isStringLiteral(first) ||
            ts.isNoSubstitutionTemplateLiteral(first))
        ) {
          messages.add(first.text);
        } else {
          problems.push({
            location,
            message:
              "The message of vscode.l10n.t() must be a plain string, so it can be extracted.",
          });
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(sourceFile);
  }

  return { messages: [...messages], problems };
};

/** The `%key%` references in `package.json`, in file order. */
export const findNlsReferences = (): string[] => {
  const text = fs.readFileSync(path.join(ROOT, "package.json"), "utf8");
  return [...new Set([...text.matchAll(/"%([^%"]+)%"/g)].map((m) => m[1]!))];
};
