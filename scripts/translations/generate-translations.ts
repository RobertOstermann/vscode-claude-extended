import chalk from "chalk";
import { execFile } from "child_process";
import { Command } from "commander";
import fs from "fs";
import path from "path";
import { promisify } from "util";

import { helpConfig } from "../utilities/commander";
import { findAllLocales, readMessages, targets } from "./shared";

const execFileAsync = promisify(execFile);

const SOURCE_LOCALE = "English";

const program = new Command()
  .name("generate-missing-translations")
  .configureHelp(helpConfig)
  .description(
    "Backfills any translation keys missing from non-English locale namespace " +
      "files (e.g. `translation.json`, `countries.json`, `states.json`, etc.) " +
      `using the English (${SOURCE_LOCALE}) source as the default. Existing key ` +
      "order in each file is preserved; new keys are appended in the same order " +
      "they appear in the English source. Keys present in a locale but no " +
      "longer present in the English source are removed, keeping locales in " +
      "sync with English.",
  )
  .option(
    "-t, --translate",
    "translate backfilled keys via the `claude` CLI instead of copying the English value as-is",
    false,
  )
  .option(
    "--locale <code>",
    "only process a single locale (e.g. --locale fr), useful for testing before running against all locales",
  )
  .option(
    "--namespace <name>",
    "only process one family of files: `nls` (package.nls) or `bundle` (l10n), useful for testing",
  )
  .option(
    "--model <name>",
    "model for the `claude` CLI to use when --translate is set (an alias like haiku, sonnet or opus runs the latest model the CLI knows, or a full ID like claude-haiku-5-5)",
    "sonnet",
  )
  .option(
    "--effort <level>",
    "effort level for the `claude` CLI to use when --translate is set (low, medium, high, xhigh, max)",
    "low",
  )
  .option(
    "-c, --concurrency <n>",
    "number of locale/namespace files to process in parallel, and the most `claude` processes --translate runs at once",
    "12",
  )
  .option(
    "-b, --batch-size <n>",
    "most keys sent to the `claude` CLI per call when --translate is set; larger batches can exceed the output limit",
    "300",
  )
  .option(
    "--dry-run",
    "report missing and stale keys per file without translating or writing anything; with --translate, also estimates the run's time and cost",
    false,
  )
  .option("-v, --verbose", "also list files that are already up to date", false)
  .addHelpText(
    "after",
    `\nIf ${chalk.cyan("--translate")} is used, the \`claude\` CLI must be ` +
      "installed and authenticated (`claude login`) — see " +
      "https://docs.claude.com/en/docs/claude-code.",
  )
  .parse();

const options = program.opts<{
  translate: boolean;
  locale?: string;
  namespace?: string;
  model: string;
  effort: string;
  concurrency: string;
  batchSize: string;
  dryRun: boolean;
  verbose: boolean;
}>();

const concurrency = Number.parseInt(options.concurrency, 10);
const batchSize = Number.parseInt(options.batchSize, 10);

if (!(concurrency > 0) || !(batchSize > 0)) {
  console.error(
    chalk.red.bold("--concurrency and --batch-size must be positive integers."),
  );
  process.exit(1);
}

/**
 * Per-call timeout, so a hung `claude` process fails its chunk instead of the
 * whole run.
 */
const CLAUDE_TIMEOUT_MS = 10 * 60 * 1000;

let claudeAvailable: boolean | undefined;

/**
 * Checks whether the `claude` CLI is installed and on PATH, caching the result
 * for the remainder of the run.
 */
async function isClaudeCliAvailable(): Promise<boolean> {
  if (claudeAvailable !== undefined) return claudeAvailable;

  try {
    await execFileAsync("claude", ["--version"]);
    claudeAvailable = true;
  } catch {
    claudeAvailable = false;
  }

  return claudeAvailable;
}

/** Compares dotted versions, returning a negative number when `a` is older. */
function compareVersions(a: string, b: string): number {
  const partsA = a.split(".").map(Number);
  const partsB = b.split(".").map(Number);
  for (let i = 0; i < Math.max(partsA.length, partsB.length); i++) {
    const diff = (partsA[i] ?? 0) - (partsB[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

/**
 * Warns when the installed `claude` CLI is older than its stable release. The
 * CLI decides which model each alias (`haiku`, `sonnet`, ...) runs, and older
 * versions map them to earlier models that can cost much more.
 */
async function warnIfClaudeCliOutdated(): Promise<void> {
  try {
    const [{ stdout: installedOutput }, { stdout: stableOutput }] =
      await Promise.all([
        execFileAsync("claude", ["--version"]),
        execFileAsync(
          "npm",
          ["view", "@anthropic-ai/claude-code", "dist-tags.stable"],
          { timeout: 15_000 },
        ),
      ]);
    const installed = /\d+\.\d+\.\d+/.exec(installedOutput)?.[0];
    const stable = stableOutput.trim();

    if (installed && stable && compareVersions(installed, stable) < 0) {
      console.warn(
        chalk.yellow.bold(
          `\n⚠️  \`claude\` CLI ${installed} is out of date (stable is ${stable}). ` +
            "Run `claude update`: older versions map model aliases like " +
            '"haiku" to earlier models, which can cost much more.\n',
        ),
      );
    }
  } catch {
    // Offline or no npm: skip the check rather than block the run.
  }
}

/**
 * Asks the `claude` CLI which model `alias` runs, with one tiny call, so the
 * log and the estimate show the real model. Returns `alias` if the call fails.
 */
async function resolveModel(alias: string, effort: string): Promise<string> {
  try {
    const { stdout } = await execFileAsync(
      "claude",
      claudeArgs("Reply with ok", "Reply with ok", alias, effort),
      { env: CLAUDE_ENV, timeout: 60_000 },
    );
    const response = JSON.parse(stdout) as {
      total_cost_usd?: number;
      modelUsage?: Record<string, unknown>;
    };
    totalCostUsd += response.total_cost_usd ?? 0;
    return Object.keys(response.modelUsage ?? {})[0] ?? alias;
  } catch {
    return alias;
  }
}

/**
 * Checks the `claude` CLI before a `--translate` run and returns the model
 * `--model` runs. A dry run goes on without the CLI, estimating with the model
 * name as given.
 */
async function prepareClaude(): Promise<string> {
  if (!(await isClaudeCliAvailable())) {
    if (options.dryRun) {
      console.warn(
        chalk.yellow(
          `\`claude\` CLI not found; estimating with "${options.model}" as given.`,
        ),
      );
      return options.model;
    }

    console.error(
      chalk.red.bold(
        "\n`claude` CLI not found or not authenticated. Install and run `claude login` " +
          "before using --translate — see https://docs.claude.com/en/docs/claude-code.",
      ),
    );
    process.exit(1);
  }

  await warnIfClaudeCliOutdated();
  const model = await resolveModel(options.model, options.effort);

  console.log(
    chalk.gray(
      `Using model "${model}"` +
        (model === options.model ? "" : ` (from "${options.model}")`) +
        ` at "${options.effort}" effort`,
    ),
  );
  return model;
}

let totalCostUsd = 0;

/**
 * Per-million-token prices (USD) and output speed per model, used by
 * `--dry-run` to estimate a `--translate` run. Matched by the longest ID
 * prefix, so dated IDs (`claude-haiku-4-5-20251001`) resolve too. Add new
 * models here as they come out; the Haiku 5.5 speed is measured, the others are
 * rough.
 */
const MODEL_ESTIMATES: Record<
  string,
  { input: number; output: number; outputTokensPerSecond: number }
> = {
  "claude-fable-5-2": { input: 8, output: 40, outputTokensPerSecond: 40 },
  "claude-fable-5": { input: 10, output: 50, outputTokensPerSecond: 40 },
  "claude-mythos-5-2": { input: 8, output: 40, outputTokensPerSecond: 40 },
  "claude-opus-5-5": { input: 4, output: 20, outputTokensPerSecond: 80 },
  "claude-opus-5": { input: 5, output: 25, outputTokensPerSecond: 60 },
  "claude-opus-4": { input: 5, output: 25, outputTokensPerSecond: 60 },
  "claude-sonnet-5": { input: 2, output: 10, outputTokensPerSecond: 120 },
  "claude-sonnet-4-6": { input: 3, output: 15, outputTokensPerSecond: 100 },
  "claude-haiku-5-5": { input: 0.1, output: 0.5, outputTokensPerSecond: 350 },
  "claude-haiku-4-5": { input: 1, output: 5, outputTokensPerSecond: 150 },
};

/**
 * Thinking tokens per output token at each effort level. Haiku 5.5 measured 0
 * at `low`; the others are rough.
 */
const THINKING_RATIO: Record<string, number> = {
  low: 0,
  medium: 0.3,
  high: 0.6,
  xhigh: 1,
  max: 1.5,
};

/**
 * Characters per billed input token, measured on 300-key batches. Includes the
 * CLI's own context and the 1.25× prompt-cache write it pays on each call.
 */
const INPUT_CHARS_PER_TOKEN = 1.3;

/**
 * Characters of English JSON per output token of the translated JSON, measured
 * across Latin and Korean output (they came out within 15%).
 */
const OUTPUT_CHARS_PER_TOKEN = 2.4;

/** Seconds each `claude` call spends starting up before it streams output. */
const CLI_STARTUP_SECONDS = 2;

/** Estimated tokens for one `claude` call, collected during a dry run. */
const chunkEstimates: { inputTokens: number; outputTokens: number }[] = [];

/** Formats seconds as `1m 5s` or `4.2s`. */
function formatDuration(seconds: number): string {
  return seconds >= 60
    ? `${Math.floor(seconds / 60)}m ${Math.round(seconds % 60)}s`
    : `${seconds.toFixed(1)}s`;
}

/**
 * Returns a function that runs async tasks with at most `limit` in flight,
 * shared across every caller so the total number of `claude` processes stays
 * bounded no matter how many files and chunks are queued.
 */
function createLimiter(limit: number) {
  let active = 0;
  const queue: (() => void)[] = [];

  return async <T>(task: () => Promise<T>): Promise<T> => {
    if (active >= limit) {
      await new Promise<void>((resolve) => queue.push(resolve));
    }
    active++;
    try {
      return await task();
    } finally {
      active--;
      queue.shift()?.();
    }
  };
}

const limitClaude = createLimiter(concurrency);

/**
 * Translates key/value pairs via the Claude Code CLI, split into chunks of
 * `batchSize` keys so each response fits in the model's output limit. Chunks
 * run in parallel through the shared `claude` process limit; a failed chunk
 * only drops its own keys, which a later run retries.
 */
async function translateBatch(
  entries: Record<string, string>,
  targetLocale: string,
  label: string,
  model: string,
  effort: string,
): Promise<Record<string, string>> {
  const pairs = Object.entries(entries);
  if (pairs.length === 0) return {};

  if (!(await isClaudeCliAvailable())) {
    console.warn(
      chalk.yellow(
        `\`claude\` CLI not found; leaving ${pairs.length} keys untranslated for ${targetLocale}`,
      ),
    );
    return entries;
  }

  const chunks = splitIntoChunks(entries);

  const results = await Promise.all(
    chunks.map((chunk, index) =>
      limitClaude(() =>
        translateChunk(
          chunk,
          targetLocale,
          chunks.length > 1
            ? `${label} [${index + 1}/${chunks.length}]`
            : label,
          model,
          effort,
        ),
      ),
    ),
  );

  return Object.assign({}, ...results) as Record<string, string>;
}

/** Splits key/value pairs into chunks of at most `batchSize` keys. */
function splitIntoChunks(
  entries: Record<string, string>,
): Record<string, string>[] {
  const pairs = Object.entries(entries);
  const chunks: Record<string, string>[] = [];
  for (let start = 0; start < pairs.length; start += batchSize) {
    chunks.push(Object.fromEntries(pairs.slice(start, start + batchSize)));
  }
  return chunks;
}

const SYSTEM_PROMPT =
  "You are a professional translator localizing this repository.";

/** Builds the `claude -p` prompt that translates one chunk. */
function buildTranslationPrompt(
  entries: Record<string, string>,
  targetLocale: string,
): string {
  return (
    "You are a professional translator. Translate the string values in the " +
    `following JSON object into the locale "${targetLocale}" (BCP-47). Keep ` +
    "every key exactly as-is. Preserve exactly as-is: placeholders like {0}, " +
    "VS Code theme icons like $(warning), Markdown command links like " +
    "[text](command:...) (translate only the link text), and `code spans`. " +
    "Return ONLY a valid JSON object " +
    "with the same keys and translated values — no markdown, no code fences, " +
    "no explanation." +
    `\n\n${JSON.stringify(entries, null, 2)}`
  );
}

/**
 * Records the estimated tokens of each `claude` call that `translateBatch`
 * would make for these entries, for the dry run's time and cost estimate.
 */
function estimateBatch(
  entries: Record<string, string>,
  targetLocale: string,
): void {
  for (const chunk of splitIntoChunks(entries)) {
    const promptChars =
      SYSTEM_PROMPT.length + buildTranslationPrompt(chunk, targetLocale).length;
    const jsonChars = JSON.stringify(chunk, null, 2).length;

    chunkEstimates.push({
      inputTokens: promptChars / INPUT_CHARS_PER_TOKEN,
      outputTokens: jsonChars / OUTPUT_CHARS_PER_TOKEN,
    });
  }
}

/**
 * Prints the estimated cost and wall-clock time of the `--translate` run,
 * spreading the calls over `concurrency` slots as `limitClaude` does.
 */
function printEstimate(model: string, effort: string): void {
  console.log(
    chalk.yellow.bold(
      `📊 Estimate for --translate with "${model}" at "${effort}" effort ` +
        chalk.gray(`(${chunkEstimates.length} \`claude\` calls)`),
    ),
  );

  const pricing = Object.entries(MODEL_ESTIMATES)
    .filter(([id]) => model.toLowerCase().startsWith(id))
    .sort(([a], [b]) => b.length - a.length)[0]?.[1];
  const thinkingRatio = THINKING_RATIO[effort] ?? 0.6;

  let inputTokens = 0;
  let outputTokens = 0;
  // Finish time of each concurrent `claude` slot; each call goes to the first free one.
  const slots = Array.from({ length: concurrency }, () => 0);

  for (const chunk of chunkEstimates) {
    const generated = chunk.outputTokens * (1 + thinkingRatio);
    inputTokens += chunk.inputTokens;
    outputTokens += generated;

    if (pricing) {
      const slot = slots.indexOf(Math.min(...slots));
      slots[slot] =
        (slots[slot] ?? 0) +
        CLI_STARTUP_SECONDS +
        generated / pricing.outputTokensPerSecond;
    }
  }

  console.log(
    chalk.gray(
      `   ~${Math.round(inputTokens).toLocaleString()} input and ` +
        `~${Math.round(outputTokens).toLocaleString()} output tokens (incl. thinking)`,
    ),
  );

  if (!pricing) {
    const missing = chalk.gray.bold(
      `unknown — add "${model}" to MODEL_ESTIMATES in scripts/translations/generate-translations.ts`,
    );
    console.log(chalk.yellow.bold(`   💰 Cost: ${missing}`));
    console.log(chalk.yellow.bold(`   ⏱️  Time: ${missing}`));
    return;
  }

  const costUsd =
    (inputTokens * pricing.input + outputTokens * pricing.output) / 1_000_000;

  console.log(
    chalk.yellow.bold(
      `   💰 Cost: ${chalk.gray.bold(`~$${costUsd.toFixed(2)}`)}`,
    ),
  );
  console.log(
    chalk.yellow.bold(
      `   ⏱️  Time: ${chalk.gray.bold(`~${formatDuration(Math.max(...slots))}`)} ` +
        chalk.gray(`(${concurrency} calls at a time)`),
    ),
  );
  console.log(
    chalk.gray(
      "   Estimated from character counts measured on Haiku 5.5 runs.",
    ),
  );
}

/**
 * Arguments for a one-shot `claude -p` call. A minimal prompt with no tools,
 * MCP, settings or skills cuts ~17k tokens per call.
 */
function claudeArgs(
  prompt: string,
  systemPrompt: string,
  model: string,
  effort: string,
): string[] {
  return [
    "-p",
    prompt,
    "--output-format",
    "json",
    "--model",
    model,
    "--effort",
    effort,
    "--system-prompt",
    systemPrompt,
    "--tools",
    "",
    "--strict-mcp-config",
    "--setting-sources",
    "",
    "--disable-slash-commands",
    "--no-session-persistence",
  ];
}

/**
 * Environment for `claude` calls. Without the flag, the CLI also sends each
 * prompt to Haiku 4.5, which doubled the cost of a Haiku 5.5 run.
 */
const CLAUDE_ENV = {
  ...process.env,
  CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1",
};

/**
 * Translates one chunk of key/value pairs via the Claude Code CLI (`claude
 * -p`), reusing the local `claude login` session rather than requiring a
 * separate API key. Requires the CLI to be installed:
 * https://docs.claude.com/en/docs/claude-code.
 */
async function translateChunk(
  entries: Record<string, string>,
  targetLocale: string,
  label: string,
  model: string,
  effort: string,
): Promise<Record<string, string>> {
  const prompt = buildTranslationPrompt(entries, targetLocale);

  try {
    const { stdout } = await execFileAsync(
      "claude",
      claudeArgs(prompt, SYSTEM_PROMPT, model, effort),
      {
        maxBuffer: 10 * 1024 * 1024,
        timeout: CLAUDE_TIMEOUT_MS,
        env: CLAUDE_ENV,
      },
    );

    const response = JSON.parse(stdout) as {
      result: string;
      total_cost_usd?: number;
    };

    if (typeof response.total_cost_usd === "number") {
      totalCostUsd += response.total_cost_usd;
      console.log(
        chalk.cyan(
          `${label}: ${Object.keys(entries).length} missing keys — translated ` +
            chalk.gray(`($${response.total_cost_usd.toFixed(4)})`),
        ),
      );
    }

    const jsonMatch = response.result.match(/\{[\s\S]*\}/);
    if (!jsonMatch) throw new Error("No JSON object found in response");

    const translated = JSON.parse(jsonMatch[0]) as Record<string, string>;

    // Omit missing keys instead of falling back to English, so a later run retries them.
    const missing = Object.keys(entries).filter((key) => !(key in translated));
    if (missing.length > 0) {
      console.warn(
        chalk.yellow(
          `${label}: response missing ${missing.length} keys; leaving them untranslated for a future run.`,
        ),
      );
      for (const key of missing) delete translated[key];
    }

    return translated;
  } catch (error) {
    console.warn(
      chalk.yellow(
        `${label}: translation request failed (${String(error)}); leaving ${Object.keys(entries).length} keys untranslated`,
      ),
    );
    return {};
  }
}

/** A recursively-nested translation namespace: string leaves or nested objects. */
type TranslationValue = string | { [key: string]: TranslationValue };
type TranslationTree = Record<string, TranslationValue>;

/**
 * Recursively finds every leaf string key in `source` that is missing (or not a
 * string) in `existing`, returning a flat map of dot-paths to their English
 * value — e.g. `{ "errors.network": "No internet connection" }`.
 */
function findMissingLeaves(
  source: TranslationTree,
  existing: TranslationTree,
  parentPath = "",
): Record<string, string> {
  const missing: Record<string, string> = {};

  for (const [key, value] of Object.entries(source)) {
    const currentPath = parentPath ? `${parentPath}.${key}` : key;
    const existingValue = existing[key];

    if (typeof value === "string") {
      if (typeof existingValue !== "string") {
        missing[currentPath] = value;
      }
      continue;
    }

    const nestedExisting =
      existingValue && typeof existingValue === "object" ? existingValue : {};

    Object.assign(
      missing,
      findMissingLeaves(value, nestedExisting, currentPath),
    );
  }

  return missing;
}

/**
 * Recursively merges `existing` with any keys from `source` that are missing,
 * preserving `source`'s key order overall at every nesting level: existing leaf
 * values are kept as-is, missing leaves are filled from `translatedMissing`
 * (keyed by dot-path, matching `findMissingLeaves`).
 */
function mergePreservingSourceOrder(
  source: TranslationTree,
  existing: TranslationTree,
  translatedMissing: Record<string, string>,
  parentPath = "",
): TranslationTree {
  const merged: TranslationTree = {};

  for (const [key, value] of Object.entries(source)) {
    const currentPath = parentPath ? `${parentPath}.${key}` : key;
    const existingValue = existing[key];

    if (typeof value === "string") {
      merged[key] =
        typeof existingValue === "string"
          ? existingValue
          : (translatedMissing[currentPath] ?? value);
      continue;
    }

    const nestedExisting =
      existingValue && typeof existingValue === "object" ? existingValue : {};

    merged[key] = mergePreservingSourceOrder(
      value,
      nestedExisting,
      translatedMissing,
      currentPath,
    );
  }

  return merged;
}

/**
 * Recursively finds every dot-path present in `existing` but no longer present
 * in `source` (at the same nesting level), e.g. `["errors.legacyKey"]`.
 */
function findStaleLeaves(
  source: TranslationTree,
  existing: TranslationTree,
  parentPath = "",
): string[] {
  const stale: string[] = [];

  for (const [key, value] of Object.entries(existing)) {
    const currentPath = parentPath ? `${parentPath}.${key}` : key;
    const sourceValue = source[key];

    if (sourceValue === undefined) {
      stale.push(currentPath);
      continue;
    }

    if (typeof value === "object" && typeof sourceValue === "object") {
      stale.push(...findStaleLeaves(sourceValue, value, currentPath));
    }
  }

  return stale;
}

/**
 * Runs `jobs` with at most `limit` in flight at once. Each job is independent
 * (it reads and writes its own locale file), so order doesn't matter.
 */
async function runWithConcurrency(
  jobs: (() => Promise<void>)[],
  limit: number,
): Promise<void> {
  let next = 0;

  const worker = async () => {
    for (let job = jobs[next++]; job; job = jobs[next++]) {
      await job();
    }
  };

  await Promise.all(
    Array.from({ length: Math.min(limit, jobs.length) }, worker),
  );
}

/**
 * Backfills missing keys across every namespace JSON file for every locale
 * (except the English source), preserving the English source's key order.
 */
async function fillMissingTranslations(opts: {
  concurrency: number;
  dryRun: boolean;
  translate: boolean;
  onlyLocale?: string;
  onlyNamespace?: string;
  model: string;
  effort: string;
  verbose: boolean;
}): Promise<void> {
  const allTargets = targets.filter((target) => fs.existsSync(target.source));
  const selectedTargets = opts.onlyNamespace
    ? allTargets.filter((target) => target.name === opts.onlyNamespace)
    : allTargets;

  if (opts.onlyNamespace && selectedTargets.length === 0) {
    console.warn(
      chalk.yellow(
        `Namespace "${opts.onlyNamespace}" not found. Use ${targets.map((target) => target.name).join(" or ")}.`,
      ),
    );
    return;
  }

  const allLocales = findAllLocales();

  if (opts.onlyLocale && !allLocales.includes(opts.onlyLocale)) {
    console.warn(
      chalk.yellow(
        `Locale "${opts.onlyLocale}" has no files. Create package.nls.${opts.onlyLocale}.json and l10n/bundle.l10n.${opts.onlyLocale}.json containing {}.`,
      ),
    );
    return;
  }

  const localeFolders = opts.onlyLocale ? [opts.onlyLocale] : allLocales;

  console.log(
    chalk.gray.bold(
      `\nChecking ${localeFolders.length} locales across ${selectedTargets.length} file families...\n`,
    ),
  );

  const startedAt = Date.now();
  /** Keys backfilled (or, in a dry run, that would be). */
  let totalMissing = 0;
  /** Missing keys `claude` didn't return; a later run retries them. */
  let totalUntranslated = 0;
  let totalStale = 0;
  let filesUpdated = 0;
  let filesUpToDate = 0;

  const jobs: (() => Promise<void>)[] = [];

  for (const target of selectedTargets) {
    const sourceContent = readMessages(target.source) as TranslationTree;

    for (const folder of localeFolders) {
      const filePath = target.localeFile(folder);
      const namespaceFile = path.basename(filePath);
      jobs.push(async () => {
        if (!fs.existsSync(filePath)) {
          console.warn(
            chalk.yellow(
              `${folder}/${namespaceFile}: file not found, skipping`,
            ),
          );
          return;
        }

        const existing = JSON.parse(
          fs.readFileSync(filePath, "utf-8"),
        ) as TranslationTree;

        const missingEntries = findMissingLeaves(sourceContent, existing);
        const staleKeys = findStaleLeaves(sourceContent, existing);

        const missingCount = Object.keys(missingEntries).length;
        const hasMissing = missingCount > 0;
        const hasStale = staleKeys.length > 0;

        if (!hasMissing && !hasStale) {
          filesUpToDate++;
          if (opts.verbose) {
            console.log(chalk.green(`✓ ${folder}/${namespaceFile}`));
          }
          return;
        }

        if (opts.dryRun) {
          totalMissing += missingCount;
          totalStale += staleKeys.length;
          if (opts.translate && hasMissing) {
            estimateBatch(missingEntries, folder);
          }
          console.log(
            chalk.cyan(
              `${folder}/${namespaceFile}: ${missingCount} missing, ${staleKeys.length} stale keys`,
            ),
          );
          return;
        }

        if (hasStale) {
          totalStale += staleKeys.length;
          console.log(
            chalk.cyan(
              `${folder}/${namespaceFile}: removing ${staleKeys.length} stale keys no longer in English`,
            ),
          );
        }

        if (hasMissing) {
          // When translating, `translateBatch` logs one combined line (with
          // cost) on completion so the two stay adjacent under concurrency.
          if (!opts.translate) {
            console.log(
              chalk.cyan(
                `${folder}/${namespaceFile}: ${missingCount} missing keys — copying English`,
              ),
            );
          }
        }

        const translatedEntries = hasMissing
          ? opts.translate
            ? await translateBatch(
                missingEntries,
                folder,
                `${folder}/${namespaceFile}`,
                opts.model,
                opts.effort,
              )
            : missingEntries
          : {};

        const writtenCount = Object.keys(missingEntries).filter(
          (key) => key in translatedEntries,
        ).length;
        totalMissing += writtenCount;
        totalUntranslated += missingCount - writtenCount;

        const merged = mergePreservingSourceOrder(
          sourceContent,
          existing,
          translatedEntries,
        );

        fs.writeFileSync(filePath, `${JSON.stringify(merged, null, 2)}\n`);
        filesUpdated++;
      });
    }
  }

  await runWithConcurrency(jobs, opts.concurrency);

  console.log();
  if (opts.translate && opts.dryRun && chunkEstimates.length > 0) {
    printEstimate(opts.model, opts.effort);
    console.log();
  }

  const elapsed = formatDuration((Date.now() - startedAt) / 1000);
  const source = opts.dryRun
    ? opts.translate
      ? "to translate"
      : "to copy from English"
    : opts.translate
      ? "translated"
      : "copied from English";

  if (opts.dryRun) {
    console.log(
      chalk.cyan.bold("🔍 Dry run summary ") + chalk.gray("(nothing written)"),
    );
  } else if (totalUntranslated > 0) {
    console.log(chalk.yellow.bold("⚠️  Finished with untranslated keys"));
  } else {
    console.log(chalk.green.bold("✅ Finished"));
  }

  printSummaryRow(
    opts.dryRun ? "To backfill" : "Backfilled",
    chalk.green.bold(`${totalMissing} keys`) + chalk.gray(` (${source})`),
  );
  printSummaryRow(
    opts.dryRun ? "Stale to remove" : "Stale removed",
    chalk.cyan.bold(`${totalStale} keys`),
  );
  if (totalUntranslated > 0) {
    printSummaryRow(
      "Untranslated",
      chalk.red.bold(`${totalUntranslated} keys`) +
        chalk.gray(" (rerun to retry)"),
    );
  }
  if (!opts.dryRun) {
    printSummaryRow("Files updated", chalk.white.bold(String(filesUpdated)));
  }
  printSummaryRow(
    "Up to date",
    chalk.white.bold(`${filesUpToDate} files`) +
      (opts.verbose ? "" : chalk.gray(" (--verbose to list)")),
  );
  if (opts.translate) {
    printSummaryRow(
      "Model",
      chalk.magenta.bold(opts.model) + chalk.gray(` (${opts.effort} effort)`),
    );
  }
  if (opts.translate && !opts.dryRun) {
    printSummaryRow(
      "Claude cost",
      chalk.yellow.bold(`$${totalCostUsd.toFixed(4)}`),
    );
  }
  printSummaryRow("Time taken", chalk.white.bold(elapsed));
  console.log();
}

/** Prints one aligned `label: value` row of the end-of-run summary. */
function printSummaryRow(label: string, value: string): void {
  console.log(`   ${chalk.gray(`${label}:`.padEnd(17))}${value}`);
}

await fillMissingTranslations({
  concurrency,
  dryRun: options.dryRun,
  translate: options.translate,
  onlyLocale: options.locale,
  onlyNamespace: options.namespace,
  model: options.translate ? await prepareClaude() : options.model,
  effort: options.effort,
  verbose: options.verbose,
});
