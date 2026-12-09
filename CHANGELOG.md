# Change Log

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](http://keepachangelog.com/)
and this project adheres to [Semantic Versioning](http://semver.org/).

## [Unreleased]

## [0.1.0] - Not released yet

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
