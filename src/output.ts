import * as vscode from "vscode";

const channel = vscode.window.createOutputChannel("Claude Code Extended");

/** The output channel, for diagnostics. Never write emails or tokens here. */
export const output = {
  channel,
  info: (message: string): void =>
    channel.appendLine(`${new Date().toISOString()} ${message}`),
  show: (): void => channel.show(true),
};
