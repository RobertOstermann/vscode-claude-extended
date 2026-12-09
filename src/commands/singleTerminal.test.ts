import { describe, expect, it, vi } from "vitest";
import type * as vscode from "vscode";

import { createSingleTerminal } from "@/commands/singleTerminal";
import { window as fakeWindow } from "~/mocks/vscode";

describe("createSingleTerminal", () => {
  const setup = () => {
    fakeWindow.createdTerminals.length = 0;
    const onClose = vi.fn<(exitCode: number | undefined) => void>();
    const terminal = createSingleTerminal(onClose);
    return { created: fakeWindow.createdTerminals, onClose, terminal };
  };

  it("opens and shows a terminal, then shows the same one again", () => {
    const { created, terminal } = setup();
    expect(terminal.showIfOpen()).toBe(false);
    terminal.open({ name: "x" } as vscode.TerminalOptions);
    expect(created).toHaveLength(1);
    expect(created[0]?.shown).toBe(1);
    expect(terminal.showIfOpen()).toBe(true);
    expect(created[0]?.shown).toBe(2);
    terminal.dispose();
  });

  it("reports the exit code when its own terminal closes, and forgets it", () => {
    const { created, onClose, terminal } = setup();
    terminal.open({ name: "x" } as vscode.TerminalOptions);
    fakeWindow.closeTerminal(fakeWindow.createTerminal({}));
    expect(onClose).not.toHaveBeenCalled();

    fakeWindow.closeTerminal(created[0]!, 2);
    expect(onClose).toHaveBeenCalledWith(2);
    expect(terminal.showIfOpen()).toBe(false);
    terminal.dispose();
  });

  it("stops listening once disposed", () => {
    const { created, onClose, terminal } = setup();
    terminal.open({ name: "x" } as vscode.TerminalOptions);
    terminal.dispose();
    fakeWindow.closeTerminal(created[0]!, 0);
    expect(onClose).not.toHaveBeenCalled();
  });
});
