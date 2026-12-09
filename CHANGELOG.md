# Change Log

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](http://keepachangelog.com/)
and this project adheres to [Semantic Versioning](http://semver.org/).

## [Unreleased]

## [0.1.0] - Not released yet

First version.

- Show the 5 hour and 7 day Claude Code usage of the active account in the status bar (`6% · 18%`), colored by how full each limit is.
- Show model-specific limits, the expected pace, when a limit will run out, and warnings for an expiring login or an expired plan in the tooltip.
- Hover the status bar item to see every account with its usage, plan, and reset times, and to switch accounts.
- Switch accounts from the status bar, the tooltip, or the Command Palette.
- Add an account, or sign in again to one whose login expired.
- Install cswap with `uv` or `pipx` when it is missing, after you confirm the command.
- Handle Anthropic rate limits quietly: keep showing the last known numbers, marked as stale, and wait before asking again.
- Choose the side of the status bar (right by default) and the priority of the item.
- Optional status bar colors for high usage (off by default).
