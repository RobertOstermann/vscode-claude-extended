# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

A public VS Code extension (`claude-extended`, publisher `RobertOstermann`) that shows Claude Code usage in the status bar and switches accounts through [cswap / claude-swap](https://github.com/realiti4/claude-swap). The plan and decisions are in [docs/plan.md](../docs/plan.md); read it before starting a phase.

## Commands

- `npm run build`: bundle `src/extension.ts` to `dist/extension.cjs` with esbuild (`scripts/build.ts`). `-- --minify` and `-- --watch` are supported.
- `npm run watch`: rebuild on change. Press F5 ("Run Extension") to launch a development host.
- `npm run ts:check`: type check with TypeScript 7 (`tsc --noEmit`).
- `npm run lint` / `npm run fix`: ESLint (Prettier runs through ESLint).
- `npm run codegen:translations`: regenerate `l10n/bundle.l10n.json` after changing a `vscode.l10n.t()` string. `npm run codegen:translations:generate` fills in other locales (uses the `claude` CLI). `npm run validate:translations` checks them.
- `npm run checks`: the same checks as the PR workflow (types, lint, tests, translations, build, audit). Run it before finishing work. `-- --fix` fixes what it can.
- `npx @vscode/vsce package`: build a `.vsix` for local testing.

- `npm test`: unit tests (Vitest). `npm run test:watch` re-runs on change.

The UI (status bar item, quick pick, terminals) is checked by hand in the development host (F5). Tests cover the logic: parsing, readings, backoff, the poller, the client, the installer, the tooltip text.

## Structure

- `src/extension.ts`: `activate` / `deactivate`, wiring only.
- `scripts/`: dev tooling run with Node or `tsx`, not part of the extension bundle. `scripts/translations/` handles translations (see Conventions).
- `package.nls.json`, `l10n/bundle.l10n.json`: the English source strings for `package.json` and for the code. Locale files are `package.nls.<locale>.json` and `l10n/bundle.l10n.<locale>.json`.
- `docs/plan.md`: the implementation plan.

## Conventions

- Use npm only (`save-exact` is on, so versions are pinned). Node is pinned in `.nvmrc`.
- Imports from `src` use the `@/` alias. Same-folder relative imports are allowed.
- No default exports (except config files). File names are camelCase.
- Only `zod` is a runtime dependency, and it gets bundled. Everything else is a dev dependency. ESLint plugins for React, TanStack, and Tailwind stay installed only because `@ostermann/eslint-config` imports them. Do not use them.
- Never call the Anthropic API from the extension. Only run `cswap list --json` and the other cswap commands, using `execFile` (no shell).
- Keep parsing, formatting, and threshold logic in pure functions that do not import `vscode`. Tests live next to the code (`*.test.ts`). `vscode` is replaced by `test/mocks/vscode.ts` in tests, and `test/fixtures/` has sample cswap output (`~/helpers` loads it). Add a test with every change in behavior.
- Settings and commands use the `claude-extended.*` prefix. User-facing text goes through `vscode.l10n.t("plain string", ...args)`: the message must be a string literal (no concatenation or variables), with `{0}` placeholders. Strings in `package.json` are `%key%` entries in `package.nls.json`. Then run `npm run codegen:translations`.
- Update `CHANGELOG.md` for user-facing changes.
- Do not commit unless asked.
