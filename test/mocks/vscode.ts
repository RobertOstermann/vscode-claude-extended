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

/** A terminal that remembers its options and whether it was shown. */
export class FakeTerminal {
  shown = 0;
  exitStatus: { code: number | undefined } | undefined;

  constructor(readonly options: unknown) {}

  show(): void {
    this.shown += 1;
  }
}

type CloseListener = (terminal: FakeTerminal) => void;
const closeListeners = new Set<CloseListener>();

/** The terminal parts of `vscode.window`. `closeTerminal` stands in for VS Code. */
export const window = {
  /** Every terminal made so far, newest last. */
  createdTerminals: [] as FakeTerminal[],
  createTerminal: (options: unknown): FakeTerminal => {
    const terminal = new FakeTerminal(options);
    window.createdTerminals.push(terminal);
    return terminal;
  },
  onDidCloseTerminal: (listener: CloseListener) => {
    closeListeners.add(listener);
    return { dispose: () => closeListeners.delete(listener) };
  },
  closeTerminal: (terminal: FakeTerminal, code?: number): void => {
    terminal.exitStatus = { code };
    for (const listener of closeListeners) listener(terminal);
  },
};

type CommandHandler = (...args: unknown[]) => unknown;
const commandHandlers = new Map<string, CommandHandler>();

/** Registers commands in memory, so a test can run them by id. */
export const commands = {
  registerCommand: (id: string, handler: CommandHandler) => {
    if (commandHandlers.has(id)) {
      throw new Error(`The command "${id}" is already registered.`);
    }
    commandHandlers.set(id, handler);
    return { dispose: () => commandHandlers.delete(id) };
  },
  executeCommand: async (id: string, ...args: unknown[]): Promise<unknown> =>
    commandHandlers.get(id)?.(...args),
  /** Whether a command is registered, for tests. */
  isRegistered: (id: string): boolean => commandHandlers.has(id),
};
