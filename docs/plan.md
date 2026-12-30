# Implementation Plan

A VS Code extension that shows [cswap](https://github.com/realiti4/claude-swap)
(claude-swap) usage in the status bar and lets you switch accounts from the
editor.

Reference: [smith89k/claude-swap-status](https://github.com/smith89k/claude-swap-status)
is a single ~300 line `extension.ts` that polls `cswap list --json`. This
project covers the same ground, but typed, translated, and split into
small modules. The groundwork was copied from `fan-three-sixty`, a web app, so
part of the work is removing what does not apply.

## What cswap gives us

Checked against the installed CLI (`cswap list --json`, `schemaVersion: 1`):

- `activeAccountNumber` and an `accounts[]` list: `number`, `email`,
  `organizationName`, `active`, `plan.label` (Pro, Enterprise, ...),
  `usageStatus` (`ok` / `unavailable` / ...), `usageAgeSeconds`,
  `loginExpiresAt`.
- `usage.fiveHour` and `usage.sevenDay`: `pct`, `resetsAt`, `countdown`
  (`4h 44m`), `clock`. The seven-day window also has `expectedPct`,
  `aheadOfPace`, `projectedExhaustionAt`, `willLastToReset`.
- `usage` is `null` for accounts it cannot read (an inactive org account here).
- Actions: `cswap switch <num|email>`, `cswap login` (adds another account and
  keeps the active one), `cswap add`, `cswap remove`, `cswap disable|enable`.
- `cswap` and `claude-swap` are both on the PATH (`~/.local/bin`).

Going beyond the reference extension: use `aheadOfPace` and
`willLastToReset` for a "you will run out before the reset" warning, and show
the plan label. Parse with Zod so a cswap schema change fails loudly instead of
showing `NaN%`.

## Rate limits

Usage comes from an Anthropic usage endpoint that cswap calls for us, and that
endpoint is rate limited (HTTP 429, sometimes with `Retry-After: 0` when an
account's hourly budget is saturated). Read from the installed cswap source,
it already does most of the work:

- A usage store caches results (about 180s) and **backs off per account**, with
  its own cadence after a 429 (6 min minimum, up to 30 min).
- On failure it serves **last-good data** and reports it as
  `lastGoodUsage`, `lastGoodFetchedAt`, `lastGoodAgeSeconds`.
- A failed row has `usageStatus: "unavailable"`, `usageError` (for example
  `http-429`, `timeout`) and `usageRetryAt` while it is backing off.
- Other non-ok statuses: `token_expired`, `relogin_required`,
  `keychain_unavailable`, `foreign_credential`, `no_credentials`, `api_key`
  (no quota to show).

So the extension must not add load or hide the problem:

- [ ] **Never call the API ourselves.** Only run `cswap list --json`, so cswap's
      backoff stays the single source of truth. No second client, no token
      handling in the extension.
- [ ] **Poll gently.** Default 120s, minimum 60s (the reference polls at 60s
      with a 30s floor). Cswap will not refetch inside its cache window
      anyway, so faster polling buys nothing.
- [ ] **Honor `usageRetryAt`.** While every account we care about is backing
      off, skip polling until the earliest `usageRetryAt` (plus a small
      margin) instead of re-running cswap on a fixed timer.
- [ ] **Back off our own failures.** If cswap itself fails (timeout, bad
      output, non-zero exit), retry with exponential backoff (30s doubling to
      10 min, jitter), reset on success. Never overlap calls (single flight).
- [ ] **Show last-good data, clearly marked.** On a 429, display
      `lastGoodUsage` with a stale marker (`$(history)`), and the tooltip says
      "Rate limited by Anthropic, retrying at 14:32, data is 6 min old". The
      status bar must not turn red or show `0%` or an error for a throttle:
      it is not a problem with the account.
- [ ] **Do not trust stale numbers for warnings.** Keep the 70% / 85% colors
      from last-good data, but never drop a warning because the refresh
      failed. If the stale data is older than a limit (default 30 min, or its
      window has already reset), show "unknown" instead of a number.
- [ ] **Distinguish causes.** Map each status to its own message and action:
      429 (wait), `token_expired` / `relogin_required` (offer `cswap login
<account>` in a terminal), `keychain_unavailable`, `api_key` (show "API
      key, no quota"), `foreign_credential`. Only `relogin_required` needs the
      user; the rest are transient or informational.
- [ ] **No notification spam.** A 429 never raises a popup; only the status
      bar and tooltip change. Log details to the output channel.
- [ ] **Manual refresh is polite.** `Refresh Usage` is debounced, and if the
      account is in backoff it says so and when it will retry rather than
      forcing a call.
- [ ] **Do not pause polling forever.** Resume at `usageRetryAt` or after a
      ceiling (15 min) even if cswap reports nothing, in case its state is
      stale.

Still to check against a real 429 (we have not seen one locally): the exact
`usageError` strings, and whether `list --json` ever blocks while waiting on
the API. The Zod schema should accept unknown `usageError` values as strings.

## Decisions

- **Runtime:** a plain Node extension host, no React. The `vite build` setup
  copied from the web app is replaced by an **esbuild** bundle (CJS, `vscode`
  external), as the reference does. Vite is not a fit for an extension host.
- **Run cswap with `execFile`, not `exec`:** no shell, arguments as an array,
  a timeout, and a `maxBuffer`. The reference interpolates the configured path
  into a shell string; we do not.
- **Polling:** one `setTimeout` loop (not `setInterval`), so a slow cswap call
  never overlaps the next one. Pause while the window is unfocused, refresh
  immediately on focus, a command, or a settings change. The delay comes from
  cswap's `usageRetryAt` and our own failure backoff (see Rate limits).
- **Testing:** Vitest for the logic, with `vscode` replaced by a small mock
  (`test/mocks/vscode.ts`) and real cswap output from `test/fixtures/`. Tests
  sit next to the code (`*.test.ts`). The UI is checked by hand with F5.
- **Translations:** `react-i18next` and `i18next-http-backend` do not fit an
  extension host. VS Code has its own mechanism, so we use that, and keep the
  groundwork's locale-folder workflow (generate, validate, i18n Ally):
  - `package.nls.json` (+ `package.nls.<locale>.json`) for command titles and
    setting descriptions in `package.json`.
  - `vscode.l10n.t()` for runtime strings, with `l10n/bundle.l10n.<locale>.json`
    generated by `@vscode/l10n-dev`.
  - The translation scripts in `scripts/translations` are adapted to read and
    write these files instead of `src/assets/locales`.
  - Ship `en` only at first; the pipeline is there for more locales.
- **Package manager and Node:** npm and Node 26, as set up by the groundwork.
- **Targets:** VS Code `^1.90` and VS Code-based editors, so publish to both
  the Marketplace and Open VSX.
- **Identity (from `vscode-inline-parameters`):** publisher `RobertOstermann`,
  MIT license, `name: claude-extended`, `displayName: Claude Code Extended`,
  repo `github.com/RobertOstermann/vscode-claude-extended`, with `homepage`
  and `bugs` set. Settings and commands use the kebab-case prefix
  `claude-extended.*`, as inline-parameters uses `inline-parameters.*`.
- **Conventions carried over from `vscode-inline-parameters`:** esbuild
  bundle with `vscode` external and `--minify` on `vscode:prepublish`; a
  `Configuration` class that wraps settings; an `Output` class holding the
  output channel; one folder per feature; `.vscodeignore` excluding `src/`;
  `CHANGELOG.md` in Keep a Changelog format; icon in `images/icon.png`;
  launch config that opens a `test/` workspace.
- **Improvements over it:** its `package.json` has stray runtime dependencies
  (`npm`, `install`) and old tooling (ESLint 8, TS 4, the deprecated `vscode`
  test runner); do not copy those. Settings changes apply live here instead of
  prompting a window reload.

## Phase 1: Clean up the groundwork

The copied config assumed a TanStack Start / Prisma / Tailwind web app. Done.

Notes on what differed from the checklist:

- ESLint plugins for React, TanStack, and Tailwind are still installed as dev
  dependencies, because `@ostermann/eslint-config` imports all of them. They
  are lint-only and never shipped. `react.version` is pinned in
  `eslint.config.js` since React is not installed.
- `@vscode/vsce` is run with `npx` instead of being a dev dependency: it
  pulls in a vulnerable `minimatch`, which fails `npm run audit`.
- The translation scripts are untouched but excluded from type checking, and
  their npm scripts and the Translations check are removed until Phase 5.
- Added `scripts/build.ts` (esbuild) and a Build and Audit step in the PR
  workflow. There was no separate audit workflow to keep.
- `.vscode/launch.json` is tracked (the rest of `.vscode` stays local, copied
  from `.vscode/recommended`).

- [x] `package.json`: set name, `displayName`, `publisher: RobertOstermann`,
      `version` `0.1.0`, `engines.vscode`, `main`, `activationEvents`
      (`onStartupFinished`), `repository`, `homepage`, `bugs`, `keywords`,
      `icon`, a real description, `license: MIT`; remove `private` and
      `UNLICENSED` (this is public). Check the `LICENSE` text is MIT.
- [x] Remove unused dependencies: React, TanStack, tRPC, Prisma, Neon,
      Tailwind, `@base-ui`, `dnd-kit`, `sonner`, `motion`, `cmdk`, and the
      rest. Keep what applies: `zod`, `ramda` (if used), `dayjs` or `Intl`,
      `type-fest`, `i18next`-free l10n tooling, and the dev tooling.
- [x] Delete `components.json`, the Tailwind/React/Router ESLint config and
      rules, `vite-plugin-*`, and `tsconfig` entries for DOM, JSX, and
      `vite/client`. Drop the `lib` DOM entry in favour of Node types.
- [x] `eslint.config.js`: keep `baseConfig`, import sorting, tsdoc,
      check-file, and the cspell plugin. Remove the TanStack, Tailwind, React
      and `@/helper/tanstack` restrictions. Fix the `ignores` list.
- [x] `tsconfig.json`: target the Node extension host (`module` Node16 or
      `preserve` with esbuild), keep `strict` and `noUncheckedIndexedAccess`,
      keep the `@/*` alias (esbuild resolves it via `tsconfig`).
- [x] `scripts/`: keep `code-checks`, `node-version-checks`,
      `npm-audit-checks`, `setup`, `utilities`. Adapt `setup.ts` (no Prisma or
      `.env` steps) and the translation scripts (see Decisions).
- [x] `.github`: keep the code-quality and audit workflows; add
      `npm run build` to the quality workflow.
- [x] `.vscode`: add `launch.json` ("Run Extension") and a `watch` build task;
      remove the `npm start` and Tailwind settings; fix `files.readonlyInclude`.
- [x] `.vscodeignore` and `.gitignore` (`dist/`, `*.vsix`).
- [x] Fill in `.claude/CLAUDE.md`: commands, structure, conventions.
- [x] Verify: `npm run lint`, `npm run ts:check`, and `npm run checks` pass on
      an empty `src/extension.ts`.

## Phase 2: Scaffold and cswap client

Layout:

```text
src/
  extension.ts          activate / deactivate, wiring only
  config.ts             typed reads of claude-extended.* settings
  cswap/
    client.ts           execFile wrapper: list(), switchTo(), errors
    schema.ts           Zod schema for `list --json`
    types.ts
  status/
    poller.ts           polling loop, focus-aware, single flight
    backoff.ts          retry schedule from usageRetryAt + own failures
    statusBar.ts        status bar item, colors, tooltip
    format.ts           progress bar, countdown, percent
  commands/
    switchAccount.ts    quick pick
    addAccount.ts       terminal running `cswap login`
    refresh.ts
  i18n/                 l10n helpers
```

- [x] `build` script (esbuild) and a `watch` script; F5 launches the extension.
- [x] `cswap/schema.ts` from the real output above; tolerate unknown fields,
      treat `usage: null` as "unavailable".
- [x] `cswap/client.ts`: resolve the executable from the setting, `execFile`
      with timeout, map failures to typed errors: `NotInstalled` (ENOENT),
      `NoAccounts`, `Timeout`, `BadOutput`.
- [x] Save a few real `list --json` outputs under `test/fixtures/` (with
      emails removed) to try the schema against by hand.

Notes on what was built:

- Files added: `src/config.ts` (only `executablePath` so far), `src/output.ts`
  (output channel), `src/cswap/{schema,types,errors,client}.ts`,
  `scripts/check-fixtures.ts` (`npm run check:fixtures`), and
  `test/fixtures/`. `extension.ts` logs the account count on startup as a
  placeholder until the status bar exists.
- The schema also reads the failure and rate limit fields (`usageError`,
  `usageRetryAt`, `lastGoodUsage`, ...), `scoped` windows, `alias`, and
  `disabled`. An unknown `usageStatus` becomes `unknown`. `pct` may be null.
- cswap prints `{ "error": { "message" } }` on failure. The client reads it, so
  the message shown is cswap's own.
- If `cswap` is not on the `PATH` (an editor started from a launcher), the
  client tries `~/.local/bin`, `/opt/homebrew/bin`, and `/usr/local/bin`, and
  remembers the one that worked. Checked with a bare `PATH`. A custom
  `executablePath` is never second-guessed.
- `list-ok.json` is real output (anonymized). The 429, empty, and error
  fixtures are written by hand from the cswap source, so replace them when a
  real one is captured.
- `NoAccounts` is thrown by `list()` when `accounts` is empty. Switching uses
  `cswap switch <number>` and treats exit code 0 as success.

## Phase 3: Status bar

Decisions made while building it:

- The item text is short: `$(pulse) 5h 6% · 7d 18%`. The account, plan, and
  reset times are only in the tooltip. `showWeekly` drops the 7d part.
- No warning or error background by default. `highlightUsage` (off) turns it
  on, with `warningThreshold` (70) and `criticalThreshold` (85).
- The tooltip lists **all** accounts (in cswap number order, whichever is active) with both windows, reset
  time and countdown, pace, the age of the reading, and why usage is missing.
  Each inactive account has a **Switch** link, and the footer has **Refresh**
  and **Switch account...**. The links are command links, allowed through
  `isTrusted.enabledCommands`.
- Clicking the item opens the switch quick pick.
- The item is on the **right** by default. `statusBarAlignment` (`right` or
  `left`) and `statusBarPriority` (default 100, higher is further left) change
  it. VS Code fixes both when an item is created, so the item is recreated when
  either setting changes (no reload needed).

- [x] Item text and the `showWeekly` setting (the compact mode and the bars
      from the first draft are dropped).
- [x] Colors from the theme, off by default, with thresholds.
- [x] Rich tooltip for every account, with switch links.
- [x] States: loading, stale (history icon), rate limited, relogin needed,
      API key, cswap missing, no accounts, error. A failed refresh keeps the
      last list and marks it stale. Numbers older than `staleAfterMinutes`, or
      from a window that has reset, show as `--`.
- [x] Click opens the switch quick pick (done here instead of Phase 4).
- [x] The poller (`status/poller.ts`, `status/backoff.ts`): one call at a
      time, a `setTimeout` loop, `usageRetryAt` honored (capped at 15 min),
      30 s to 10 min backoff with jitter on cswap failures, paused while the
      window is unfocused, a manual refresh within 5 s of a call is ignored.
- [x] Settings added: `pollIntervalSeconds`, `showWeekly`, `staleAfterMinutes`,
      `highlightUsage`, `warningThreshold`, `criticalThreshold`.
- [x] Commands added: `Switch Account` (quick pick, or an account number from
      the tooltip) and `Refresh Usage`.

Checked by running the pure code and the poller against the fixtures with a
fake clock. Still to check by hand in the development host (F5): how the item
and tooltip look, that the tooltip stays open while the mouse is over it, and a
real switch.

## Phase 4: Commands and settings

- [x] `Claude Code Extended: Switch Account`: the quick pick lists every
      account, with "Add New Account..." at the end.
- [x] `Claude Code Extended: Add Account`: opens a terminal running
      `cswap login` (the program is started directly, so no shell quoting),
      reuses the terminal if it is still open, and refreshes when it closes.
      The tooltip's **Sign in again** link runs `cswap login <number>` for an
      account whose login expired or is about to (`claude-extended.signInAgain`,
      hidden from the Command Palette).
- [x] `Refresh Usage` (Phase 3) and `Show Output`. The output channel logs one
      line per cswap call (command name, duration, result kind, never emails
      or tokens) and every failure.
- [x] Settings: all present since Phase 3. `compact` is dropped (the text is
      already short) and `staleAfterSeconds` was a duplicate of
      `staleAfterMinutes`.
- [x] Settings apply without a reload: the item is redrawn on any change, and
      a new executable or interval refreshes right away.
- [x] Switch notice. Checked in the cswap source and README: no restart is
      needed. On Linux and Windows the new login is used from the next
      message. On macOS it is in the Keychain, which Claude Code caches for
      about 30 seconds (reopening the Claude Code tab applies it at once). The
      notice after a switch says that, by platform.
- [x] The tooltip's error notices now have links: set the executable path
      (cswap missing), sign in (no accounts), show the log (other errors).

Not checked in a real window yet: the sign in terminal, the quick pick, and a
real switch.

## Phase 4b: Install cswap

Added after Phase 4: the extension can install cswap when it is missing.

- Command `Claude Code Extended: Install cswap` (`claude-extended.installCswap`).
  It finds `uv` (preferred, as the cswap README suggests) or `pipx`, on the
  `PATH` or in the usual places. Nothing runs until you confirm a modal that
  shows the exact command (`uv tool install claude-swap`). It then runs in a
  visible terminal (the tool is started directly, no shell).
- The package name and arguments are constants in `cswap/installer.ts`, never
  from a setting. The extension does **not** install `uv` itself (no
  `curl | sh`): with neither tool, it offers links to the uv instructions and
  the cswap page.
- Where it shows up: a **Install cswap** link in the tooltip when cswap is
  missing, a click on the status bar item in that state, and a one-time
  notification on startup ("Install" / "Don't ask again", remembered in
  `globalState`).
- When the terminal closes, the extension checks again. If cswap is found and
  has no accounts, it offers **Sign in**. If it is still not found, it says
  whether the install failed (exit code) or cswap is installed but not on the
  `PATH` yet, and offers to set the path. (`~/.local/bin`, where `uv tool`
  puts it, is already checked as a fallback.)

Checked: finding `uv` with a full and with a bare `PATH`, the translation
checks, and the build. Not checked: the actual install, since I did not want to
change your machine. Try it on a machine without cswap, or temporarily set
`claude-extended.executablePath` to a wrong path to see the missing state.

## Phase 5: Translations

Done with VS Code's own mechanism, with English as the only shipped language.

- [x] `package.nls.json` holds every `package.json` string (`%key%`), and
      `package.json` points `l10n` at `./l10n`.
- [x] Every runtime string goes through `vscode.l10n.t()`. Errors from cswap are
      turned into translated text by `status/describeError.ts`. Only cswap's own
      message (kind `failed`) stays in English, and log lines are English.
- [x] `npm run codegen:translations` writes `l10n/bundle.l10n.json` from the
      `l10n.t()` calls. It uses the TypeScript API
      (`scripts/translations/shared.ts`) instead of `@vscode/l10n-dev`, whose
      `glob` dependency has an unfixable audit finding. It also fails on a call
      whose message is not a plain string, which could not be translated.
- [x] `npm run validate:translations` fails when the bundle is out of date,
      `package.json` and `package.nls.json` disagree, a locale file is missing
      or has extra keys, or a translation changes a `{0}` placeholder, a
      `$(icon)`, a `(command:...)` link, or a `code span`. It runs in
      `npm run checks` and the PR workflow.
- [x] `npm run codegen:translations:generate` (the old backfill script, adapted)
      fills missing keys in `package.nls.<locale>.json` and
      `l10n/bundle.l10n.<locale>.json`, with `-t` translating through the
      `claude` CLI. To add a locale, create both files containing `{}`, then
      run it.
- [x] The two codegen scripts from the web app were deleted (nothing to
      generate types for).
- [x] i18n Ally settings point at `l10n` and the repo root, flat keys, with a
      pattern for `l10n.t()`.

Checked by adding and removing a throwaway `fr` locale: the dry run, the copy
from English, and the validator (including a broken placeholder) all behaved.
Not checked: `-t` (translating through the `claude` CLI, which costs money),
loading a non-English bundle in VS Code, and the i18n Ally settings (I cannot
run that extension here).

Known gaps: the `5h` and `7d` labels and the duration units (`4h 44m`, `3d 12h`)
are not translated.

## Phase 6: Quality and release

Prepared, **not published**. Nothing in this phase publishes or pushes.

- [x] `npm run checks` passes (types, lint, translations, build, audit). The PR
      workflow runs the same steps.
- [x] `CHANGELOG.md` (Keep a Changelog), with 0.1.0 marked as not released.
- [x] `images/icon.png` (256 px, made from `images/icon.svg`, which is not
      shipped).
- [x] README: get started with cswap, features, commands, settings, notes, and
      the unofficial notice.
- [x] Packaged with `vsce` to a scratch folder and checked the contents: code,
      README, change log, license, icon, `package.nls.json`, `l10n/`. No source,
      scripts, or docs. The `.vsix` is not committed (`*.vsix` is ignored).
- [x] `.github/workflows/release.yml`: pushing a `v*` tag checks that the tag
      matches `package.json`, runs the checks, builds the `.vsix`, and attaches it
      to a **draft** GitHub release. Publishing is a separate manual run on a
      tag ("Run workflow", `publish` ticked) in the `release` environment, using
      the `VSCE_PAT` and `OVSX_PAT` secrets.
- [x] Security: `executablePath` is `machine` scoped, so a repository cannot
      point it at its own program through workspace settings. The extension
      declares untrusted workspaces as supported because of that.

Still to do by you before the first release:

- [ ] Screenshots or a GIF for the README and Marketplace (needs the extension
      running in a window; I did not make or fake any).
- [ ] Try the extension in a development host (F5) and from the `.vsix`
      (`Extensions: Install from VSIX...`), including the checks listed in
      Phases 3, 4, and 4b.
- [ ] Create the `RobertOstermann` publisher on the Marketplace, make a token
      (`VSCE_PAT`), and claim the namespace on Open VSX (an Eclipse account,
      `npx ovsx create-namespace RobertOstermann`, and `OVSX_PAT`).
- [ ] Create the `release` environment with required reviewers, and add the two
      secrets.
- [ ] Set the date in the change log, bump the version if needed, tag `v0.1.0`.

## Tests

Added after Phase 6: 119 tests in 10 files (`npm test`), also run by
`npm run checks`, the PR workflow, and the release workflow. They cover the
schema and parser, the client (error mapping, fallback paths, no shell), the
installer, readings (stale, reset, too old, levels), backoff, the poller (fake
timers: intervals, `usageRetryAt`, failures, debounce, focus), and the tooltip
text (links, escaping, error notices). Breaking the backoff base, the reset
check, and the fallback rule each made tests fail.

## Later

- Auto-switch awareness: show when `cswap auto` is on and its threshold.
- Per-workspace account mapping (`cswap map`) shown in the status bar.
- Show all accounts at once in the tooltip.
- Notifications when an account crosses a threshold or resets.
- Windows and Linux testing (the executable lookup and terminal behavior).
- More tests: the status bar item and the commands (quick pick, terminals)
  with a fuller `vscode` mock, or `@vscode/test-electron` for a smoke test of
  activation.

## Open questions

1. **Marketplace and Open VSX accounts.** Is the `RobertOstermann` publisher
   already set up on both, and do you have the PATs (`VSCE_PAT`, `OVSX_PAT`)?
   Inline-parameters has no release workflow, so I assume you publish by hand;
   say if you want CI to do it.
2. **Name.** The plan assumes `claude-extended` / "Claude Code Extended"
   (matching the repo and README). Change it now if you want something else, as
   the id cannot change after publishing.
3. **Minimum cswap version.** The JSON `schemaVersion` is 1 today; the plan is
   to warn and try on other versions rather than refuse.
