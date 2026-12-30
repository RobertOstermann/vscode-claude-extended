# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](http://keepachangelog.com/)
and this project adheres to [Semantic Versioning](http://semver.org/).

## [0.4.2] - 2026-12-30

### Changed

- When a login is about to expire, the tooltip and the usage dashboard offer to sign in again next to the warning, instead of only once it has expired.

## [0.4.1] - 2026-12-26

### Changed

- The **Sessions by cost** table of the usage dashboard shows the project before the session.

## [0.4.0] - 2026-12-26

### Added

- The **Sessions by cost** table of the usage dashboard names each session by its title, the one you gave it or the one Claude Code generated, and has the project in its own column. You can search by either.

## [0.3.1] - 2026-12-25

### Changed

- The **Keep awake** button shows whether the Mac is being kept awake right now. It is filled while a Claude Code session is working, and only outlined while it is on but waiting for one, when the Mac can sleep.

## [0.3.0] - 2026-12-22

### Added

- On a Mac, a **Keep awake** button in the usage dashboard. While it is on, the Mac does not go to sleep by itself as long as a Claude Code session is working. It is off until you click it, and closing the dashboard turns it off. In the bottom panel, hiding the dashboard also turns it off.

## [0.2.2] - 2026-12-10

### Removed

- The "Switching to …" and "Switched to …" messages in the status bar when switching accounts. The status bar item itself shows the new account.

## [0.2.1] - 2026-12-09

### Changed

- The dashboard combines its class names with shadcn's `cn` package instead of `clsx` and `tailwind-merge`. Nothing looks different.

## [0.2.0] - 2026-12-09

### Added

- Show the usage dashboard in the bottom panel, next to the terminal. It is hidden until you open it with "Show Usage Dashboard in Panel". The button in its title bar opens the dashboard in an editor tab. The layout adapts to the size of the view, so it also works when moved to a side bar.
- When the usage reading of the signed-in account is more than 10 minutes old, or a limit has reset since it, have Claude Code read it again (`claude -p /usage`, which calls no model). Turn it off with `claude-extended.refreshWithClaude`. Set `claude-extended.claudeExecutablePath` if `claude` is not on your `PATH`.
- Show the signed-in account's usage from Claude Code's own reading when cswap fails or is missing.
- Translations: Chinese (Simplified), Japanese, German, French, Spanish, and Brazilian Portuguese. They are machine translated, so corrections are welcome.

### Changed

- Enterprise accounts have no usage limits, so the status bar shows today's cost (for example `$1.20`) and the tooltip and the dashboard show the cost (today, 7 days, 30 days) instead of the limits.
- The message after switching accounts is now just "Switched to …". How long Claude Code takes to pick up the new account is in the tooltip.

### Fixed

- The status bar shows `Claude` when there is no number to show (it used to show `-- · --`), with a history icon when the last reading is too old, and a dash for the one number that is missing, as in `– · 27%`.
- The status could say "reset, waiting for a new reading" while `/usage` in Claude Code worked. The newer reading that Claude Code saves in `~/.claude.json` is now used too.

## [0.1.0] - 2026-12-09

First version.

- Show the 5 hour and 7 day Claude Code usage of the active account in the status bar (`6% · 18%`), colored by how full each limit is.
- Show model-specific limits, the expected pace, when a limit will run out, and warnings for an expiring login or an expired plan in the tooltip.
- Click the status bar item to open a usage dashboard: every account with its limits, and cost, tokens, requests, and sessions from your local Claude Code logs, by day, model, project, and session. Sort and search the tables, filter by account, and switch accounts from it. Nothing leaves your computer.
- Hover the status bar item to see every account with its usage, plan, reset times, and estimated cost (today, 7 days, 30 days), and to switch accounts.
- Switch accounts from the dashboard, the tooltip, or the Command Palette. Accounts are always listed in the same order (by cswap number), whichever one is active.
- Add an account, or sign in again to one whose login expired.
- Install cswap with `uv` or `pipx` when it is missing, after you confirm the command.
- Use Claude Code's own latest usage reading (`~/.claude/usage-cache.json`) for the active account when it is newer than cswap's, so the numbers stay current while cswap waits out a rate limit. It is not used when it still holds the numbers of another account, for example right after a switch to an Enterprise seat without limits.
- Handle Anthropic rate limits quietly: keep showing the last known numbers, marked as stale, and wait before asking again.
- Choose the side of the status bar (right by default) and the priority of the item.
- Optional status bar colors for high usage (off by default).
