/**
 * Helpers for the Markdown of the status bar tooltip. Pure: they build text,
 * and do not import `vscode`.
 */

/** Escapes text so it is not read as Markdown. */
export const escape = (text: string): string =>
  text.replace(/[\\`*_{}[\]()<>#+\-.!|~]/g, "\\$&");

/**
 * A link that runs a command, with its arguments as JSON. The command must be
 * allowed in `isTrusted` of the Markdown string.
 */
export const commandLink = (
  label: string,
  command: string,
  args?: unknown[],
): string =>
  `[${label}](command:${command}${
    args ? `?${encodeURIComponent(JSON.stringify(args))}` : ""
  })`;

/**
 * Wraps text in a theme color, such as `charts-red`. Needs `supportHtml` on the
 * Markdown string.
 */
export const colored = (text: string, themeColor: string): string =>
  `<span style="color:var(--vscode-${themeColor});">${text}</span>`;

/** Dimmed text for details. */
export const dim = (text: string): string =>
  colored(text, "descriptionForeground");

/** Indent for a detail line under another line. */
export const INDENT = "&emsp;&ensp;";

const BAR_SEGMENTS = 10;

/** A small bar for a percent, for example `▰▰▱▱▱▱▱▱▱▱`, filled in a color. */
export const usageBar = (pct: number, fillColor: string): string => {
  const filled = Math.round(
    (Math.min(100, Math.max(0, pct)) / 100) * BAR_SEGMENTS,
  );
  return (
    (filled > 0 ? colored("▰".repeat(filled), fillColor) : "") +
    (filled < BAR_SEGMENTS ? dim("▱".repeat(BAR_SEGMENTS - filled)) : "")
  );
};
