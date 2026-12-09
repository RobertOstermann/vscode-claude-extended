/**
 * A small stand-in for the `vscode` module, for the unit tests. It only has
 * what the code under test uses.
 */

/** Fills `{0}`, `{1}`, ... like `vscode.l10n.t` does without a translation. */
export const l10n = {
  t: (message: string, ...args: unknown[]): string =>
    // Like the real one, a message without arguments is left as it is
    args.length === 0
      ? message
      : message.replace(/\{(\d+)\}/g, (_, index: string) =>
          String(args[Number(index)]),
        ),
};

export const env = { language: "en-US" };

/** Collects the Markdown that is added to it. */
export class MarkdownString {
  value: string;
  isTrusted: unknown;
  supportThemeIcons: boolean;

  constructor(value = "", supportThemeIcons = false) {
    this.value = value;
    this.supportThemeIcons = supportThemeIcons;
  }

  appendMarkdown(text: string): this {
    this.value += text;
    return this;
  }
}

export class ThemeColor {
  constructor(readonly id: string) {}
}

export const StatusBarAlignment = { Left: 1, Right: 2 } as const;
