import * as vscode from "vscode";

/** A terminal that is open at most once, for a command that runs a program. */
export type SingleTerminal = {
  /** Brings the terminal to the front if it is open. Returns whether it was. */
  showIfOpen: () => boolean;
  /** Opens the terminal and shows it. Call only when `showIfOpen` is false. */
  open: (options: vscode.TerminalOptions) => void;
  dispose: () => void;
};

/**
 * Creates the terminal holder. `onClose` gets the exit code of the program when
 * its terminal closes, if VS Code knows it.
 */
export const createSingleTerminal = (
  onClose: (exitCode: number | undefined) => void,
): SingleTerminal => {
  let terminal: vscode.Terminal | undefined;

  const closeListener = vscode.window.onDidCloseTerminal((closed) => {
    if (closed !== terminal) return;
    terminal = undefined;
    onClose(closed.exitStatus?.code);
  });

  return {
    showIfOpen: () => {
      terminal?.show();
      return terminal !== undefined;
    },
    open: (options) => {
      terminal = vscode.window.createTerminal(options);
      terminal.show();
    },
    dispose: () => closeListener.dispose(),
  };
};
