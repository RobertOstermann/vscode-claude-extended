# Claude Code Extended

<p align="center">
  <img src="images/icon.png" width="128" alt="Claude Code Extended">
</p>

See your Claude Code usage in the VS Code status bar, and switch between your Claude accounts without leaving the editor.

It is a small add-on for [claude-swap](https://github.com/realiti4/claude-swap) (`cswap`). **It needs claude-swap to work with more than one account.** The extension shows what `cswap` reports and runs `cswap` commands. If `cswap` fails, it still shows the signed-in account's usage from Claude Code's own files, when Claude Code has a recent reading. It never talks to the Anthropic API itself, and it never sees your tokens.

> **Unofficial.** This extension is not made by or affiliated with Anthropic or the author of claude-swap. "Claude" is a trademark of Anthropic.

## Get started

1. **Install cswap.** If it is missing, the extension offers to install it for you (see [Install cswap](#install-cswap)). Or do it yourself:

   ```bash
   uv tool install claude-swap
   # or
   pipx install claude-swap
   ```

2. **Add an account.** Sign in to Claude Code, then run `cswap add`. To add more accounts, run `cswap login`, or use **Claude Code Extended: Add Account**.
3. **Install this extension.** The status bar item appears once the editor has started.

Check that cswap works with `cswap list --json`.

## Features

### Usage at a glance

The status bar shows the usage of the active account:

```text
6% · 18%
```

- The first number is the 5 hour limit and the second is the 7 day limit. The tooltip labels them Session and Weekly and shows a bar for each.
- If the numbers could not be refreshed, you see the last known values, and the tooltip says how old they are.
- `--` means the number is unknown, for example because the window has already reset, or the reading is too old.

### Every account on hover

Hover over the item to see every account with its plan, usage, reset times, how the week is going, and its estimated cost for today, 7 days, and 30 days (from your local logs, see below; accounts in the same organization share one cost, so it is shown once for all accounts). The tooltip has links to **Dashboard**, **Refresh**, and **Switch**. Clicking the item opens the dashboard.

### Usage dashboard

Click the status bar item (or run **Claude Code Extended: Open Usage Dashboard**) to open the dashboard. It follows your theme and has:

- Every account as a card, with its Session and Weekly limits, a marker for where you would be at an even pace, reset times, and a warning when a limit will run out early. Inactive accounts have a **Switch** button.
- Estimated cost, tokens, requests, and sessions for 7 days, 30 days, 90 days, or all time, for all accounts together or for one account. The account picker appears when you have more than one. Claude Code logs record the organization of each session, so accounts in the same organization share one choice, and sessions without a known owner (or from a removed account) appear under **Other sessions**.
- A daily cost chart split by model, the cost by model, and a breakdown of input, output, and cache tokens.
- Tabs with every model, every project, and your most expensive sessions. Click a column heading to sort it, use the pages for long lists, and use the search box to find a model, project, or session. The search is fuzzy, so a typo still finds it.
- On a Mac, a **Keep awake** button. While it is on, the Mac does not go to sleep by itself as long as a Claude Code session is working. The button is filled while the Mac is being kept awake, and only outlined while it is on but no session is working. The screen can still turn off, and closing the lid still puts the Mac to sleep. Closing the dashboard turns it off, and so does hiding it in the bottom panel. The button is not there in remote windows.

The numbers below the accounts come from the logs Claude Code writes on your computer (`~/.claude/projects`, or the folder in `CLAUDE_CONFIG_DIR` or the `claude-extended.claudeDirectory` setting). The extension only reads them, and nothing is sent anywhere. The cost is an estimate from the token counts and public per-token prices, for the models it knows. It is not your bill, and a subscription is not charged per token. A model without a known price is left out of the cost, and the dashboard says so.

### Switch accounts

Use the **Switch** button in the dashboard, the **Switch** link in the tooltip, or run **Claude Code Extended: Switch Account**.

Claude Code does not need a restart. On Linux and Windows it uses the new account from your next message. On macOS it can take about 30 seconds, because the login is cached. Reopen the Claude Code tab to apply it right away.

### Add an account, or sign in again

**Claude Code Extended: Add Account** opens a terminal that runs `cswap login`. If an account's login has expired or expires within a week, its entry in the tooltip and in the usage dashboard has **Sign in again**.

### Install cswap

If `cswap` is not found, the status bar says so, and the extension offers to install it. Nothing runs until you confirm. It uses `uv tool install claude-swap` (or `pipx install claude-swap`), in a terminal you can see. If you have neither `uv` nor `pipx`, it opens their instructions instead. It never installs them for you.

### Rate limits

Anthropic rate limits the usage lookups. The extension asks `cswap` (every 2 minutes by default), and `cswap` caches and backs off by itself. When the reading of the signed-in account is more than 10 minutes old, it also runs `claude -p /usage`, at most once every 10 minutes, so Claude Code reads the usage again. This calls no model. Turn it off with `claude-extended.refreshWithClaude`. While it is limited, you see the last known numbers marked as stale, and the tooltip says when it will try again. There are no popups and no error colors for this.

## Commands

Open the Command Palette and type **Claude Code Extended**.

| Command                                      | What it does                                     |
| -------------------------------------------- | ------------------------------------------------ |
| `Claude Code Extended: Open Usage Dashboard` | Open the usage dashboard.                        |
| `Claude Code Extended: Switch Account`       | Pick an account to switch to.                    |
| `Claude Code Extended: Add Account`          | Open a terminal to sign in to another account.   |
| `Claude Code Extended: Install cswap`        | Install cswap with `uv` or `pipx`, after asking. |
| `Claude Code Extended: Refresh Usage`        | Ask cswap for the usage now.                     |
| `Claude Code Extended: Show Output`          | Open the log, for troubleshooting.               |

## Settings

| Setting                                | Default  | Description                                                                                                              |
| -------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------ |
| `claude-extended.executablePath`       | `cswap`  | Path to `cswap`, if it is not on your `PATH`. Can only be set in your user settings.                                     |
| `claude-extended.claudeDirectory`      | empty    | Folder with your Claude Code data, for the dashboard. Empty uses `CLAUDE_CONFIG_DIR` or `~/.claude`. User settings only. |
| `claude-extended.refreshWithClaude`    | `true`   | Have Claude Code read the usage again when the reading is old.                                                           |
| `claude-extended.claudeExecutablePath` | `claude` | Path to `claude`, if it is not on your `PATH`. Can only be set in your user settings.                                    |
| `claude-extended.pollIntervalSeconds`  | `120`    | How often to ask cswap for usage. Minimum 60.                                                                            |
| `claude-extended.showWeekly`           | `true`   | Show the 7 day usage next to the 5 hour usage.                                                                           |
| `claude-extended.statusBarAlignment`   | `right`  | Which side of the status bar the item is on (`right` or `left`).                                                         |
| `claude-extended.statusBarPriority`    | `100`    | Where the item is on its side. A higher number is further to the left.                                                   |
| `claude-extended.staleAfterMinutes`    | `30`     | How long to show the last known numbers when usage cannot be refreshed. After that: `--`.                                |
| `claude-extended.highlightUsage`       | `false`  | Color the status bar background when usage is high.                                                                      |
| `claude-extended.warningThreshold`     | `70`     | Percent from which the status bar gets the warning color (needs `highlightUsage`).                                       |
| `claude-extended.criticalThreshold`    | `85`     | Percent from which the status bar gets the error color (needs `highlightUsage`).                                         |

## Notes

- **Remote development.** The extension runs where your workspace runs (for example on an SSH host), and so does the `cswap` it uses. Install cswap there too.
- **Privacy.** The extension reads the output of `cswap`, Claude Code's logs, which sessions are working (`~/.claude/sessions`, only while **Keep awake** is on), and the account and usage reading in `~/.claude.json` and `~/.claude/usage-cache.json`. The extension itself sends nothing anywhere; `cswap` and Claude Code contact Anthropic to read your usage. Emails are shown in the tooltip and the picker. The log has command names, timings, and error messages, and no tokens.
- **Troubleshooting.** Run **Claude Code Extended: Show Output**.

## Contributing

See [CLAUDE.md](.claude/CLAUDE.md) for the commands and conventions, and [docs/plan.md](docs/plan.md) for the plan. Changes are listed in the [change log](CHANGELOG.md).

## License

[MIT](LICENSE)
