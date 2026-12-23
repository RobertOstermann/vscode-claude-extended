# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

A public VS Code extension (`claude-extended`, publisher `RobertOstermann`) that shows Claude Code usage in the status bar, has a usage dashboard, and switches accounts through [cswap / claude-swap](https://github.com/realiti4/claude-swap). The plan and decisions are in [docs/plan.md](../docs/plan.md); read it before starting a phase.

## Commands

- `npm run build`: bundle `src/extension.ts` to `dist/extension.cjs` and the dashboard (`webview/`) to `dist/webview/` (esbuild for the script, the Tailwind CLI for the CSS), through `scripts/build.ts`. `-- --minify` and `-- --watch` are supported.
- `npm run watch`: rebuild on change. Press F5 ("Run Extension") to launch a development host.
- `npm run ts:check`: type check with TypeScript 7 (`tsc --noEmit`), for the extension and for `webview/` (its own `tsconfig.json`, with the DOM types).
- `npm run lint` / `npm run fix`: ESLint (Prettier runs through ESLint).
- `npm run codegen:translations`: regenerate `l10n/bundle.l10n.json` after changing a `vscode.l10n.t()` string. `npm run codegen:translations:generate` fills in other locales (uses the `claude` CLI). `npm run validate:translations` checks them.
- `npm run checks`: the same checks as the PR workflow (types, lint, tests, translations, build, audit). Run it before finishing work. `-- --fix` fixes what it can.
- `npx @vscode/vsce package`: build a `.vsix` for local testing.

- `npm test`: unit tests (Vitest). `npm run test:watch` re-runs on change.

The UI (status bar item, quick pick, terminals) is checked by hand in the development host (F5). Tests cover the logic: parsing, readings, backoff, the poller, the client, the installer, the tooltip text.

## Structure

- `src/extension.ts`: `activate` / `deactivate`, wiring only.
- `src/commands/`: one module per command (or pair of commands). Each `create...Command` registers its own commands and returns `{ run, dispose }`; command ids are in `ids.ts`.
- `src/status/`: the poller, the readings of an account, the status bar item, and its tooltip (`markdown.ts` has the Markdown helpers).
- `src/common/`: small pure helpers used across the folders and by the webview: `format` (durations, percents, clock times, costs), `time` (time constants, `parseTime`, `startOfDay`), `errors` (`toErrorMessage`), `json` (`tryParseJson`), `zod` (`lenient`). No `vscode` imports.
- `src/messages/`: translated texts that more than one surface shows (the tooltip, the dashboard, the commands), such as why an account has no usage or what is wrong with cswap. Uses `vscode.l10n`.
- `src/usage/`: reads the Claude Code logs (`~/.claude/projects/**/*.jsonl`, including subagent logs) for the dashboard: `parse` (a log line to a request), `pricing`, `aggregate` (requests to days, models, projects, sessions), `scanner` (files, with a per-file cache). `costTracker` turns a scan into the costs of the status bar tooltip. All pure except the scanner, which only uses `fs`.
- `src/keepAwake/`: the **Keep awake** button of the dashboard (macOS only). `sessions` reads which Claude Code sessions are working, `keepAwake` runs `caffeinate` while one is.
- `src/dashboard/`: the host side of the dashboard. `panel.ts` owns the webview panel, `protocol.ts` has the messages and the data (shared with the webview, types only), `accountsView.ts` turns cswap data into plain data, `labels.ts` has the translated texts, `html.ts` builds the page with its Content Security Policy.
- `webview/`: the dashboard UI. React 19, Tailwind 4, shadcn-style components over Base UI (`components/ui/`), a `DataTable` on TanStack Table (`components/table/`, built like the one in fan-three-sixty: sorting menu in the column headings, fuzzy search with fuse.js, row count, pages; columns are `DataTableColumnDef`s with `meta.hide`, `meta.search`, and `meta.alignEnd`) and TanStack Charts (the daily cost chart). It runs in a browser, so it must not import `vscode` or node modules. It may import pure code from `src` (`@/common/*`, `@/usage/*`, `@/dashboard/protocol`). Imports inside it use `@webview/`. It has no access to `vscode.l10n`, so every text is a key in `src/dashboard/labelKeys.ts`, translated in `labels.ts` and sent to the webview.
- `scripts/`: dev tooling run with Node or `tsx`, not part of the extension bundle. `scripts/translations/` handles translations (see Conventions).
- `package.nls.json`, `l10n/bundle.l10n.json`: the English source strings for `package.json` and for the code. Locale files are `package.nls.<locale>.json` and `l10n/bundle.l10n.<locale>.json`.
- `docs/plan.md`: the implementation plan.

## Conventions

- Use npm only (`save-exact` is on, so versions are pinned). Node is pinned in `.nvmrc`.
- Imports from `src` use the `@/` alias. Same-folder relative imports are allowed.
- No default exports (except config files). File names are camelCase.
- Only `zod` is a runtime dependency, and it gets bundled. Everything else is a dev dependency. That includes the dashboard's React, Base UI, and Tailwind packages, which are bundled into `dist/webview/`. The TanStack ESLint plugins stay installed only because they are peers of `@ostermann/eslint-config` (its `reactConfig` imports the Query one). Do not use them.
- Files with JSX are PascalCase (`StatCards.tsx`), as the ESLint config wants. Other files are camelCase.
- The dashboard colors come from VS Code theme variables (`--vscode-*`, mapped to shadcn tokens in `webview/styles.css`), never fixed colors. The page's Content Security Policy has no `unsafe-inline`: do not use `style="..."` in HTML strings or `dangerouslySetInnerHTML`. React's `style` prop is fine. TanStack Charts still writes one `style` attribute on its SVG, which the browser blocks (a warning in the webview's developer tools): `webview/styles.css` has the same rule, so nothing is lost.
- Never call the Anthropic API from the extension. Only run `cswap list --json`, the other cswap commands, and `claude -p /usage` when the reading is old (`src/usage/claudeRefresh.ts`), and `caffeinate` (`src/keepAwake/keepAwake.ts`), using `execFile` or `spawn` (no shell). The extension may also read Claude Code's files on disk, read-only: the logs, the status of its sessions (`sessions/<pid>.json`, never the `.key` files next to them), and its own usage reading (`.claude.json` and `usage-cache.json`, see `src/usage/claudeCache.ts`), which it falls back to when cswap fails. Nothing from them leaves the computer, and nothing is logged beyond counts.
- Costs are estimates from `src/usage/pricing.ts`, whose prices were checked against the `cost-state` entries in Claude Code's own logs. Add a model there only with prices checked the same way, and a test. A model without a price shows no cost instead of a guess.
- Keep parsing, formatting, and threshold logic in pure functions that do not import `vscode`. Tests live next to the code (`*.test.ts`). `vscode` is replaced by `test/mocks/vscode.ts` in tests, and `test/fixtures/` has sample cswap output (`~/helpers` loads it). Add a test with every change in behavior.
- Settings and commands use the `claude-extended.*` prefix. User-facing text goes through `vscode.l10n.t("plain string", ...args)`: the message must be a string literal (no concatenation or variables), with `{0}` placeholders. Strings in `package.json` are `%key%` entries in `package.nls.json`. Then run `npm run codegen:translations`.
- Update `CHANGELOG.md` for user-facing changes. Do not add an `[Unreleased]` section, and never mark a version "Not released yet": every entry goes under a version number with a date (`## [1.2.3] - YYYY-MM-DD`).
- Do not commit unless asked.
