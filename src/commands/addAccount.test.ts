import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as vscode from "vscode";

import type { AddAccountCommand } from "@/commands/addAccount";
import { createAddAccountCommand } from "@/commands/addAccount";
import { COMMAND_ADD_ACCOUNT, COMMAND_SIGN_IN_AGAIN } from "@/commands/ids";
import type { CswapClient } from "@/cswap/client";
import type { Poller } from "@/status/poller";
import { commands as fakeCommands, window as fakeWindow } from "~/mocks/vscode";

const shellArgs = (index: number): unknown =>
  (fakeWindow.createdTerminals[index]?.options as { shellArgs: string[] })
    .shellArgs;

describe("createAddAccountCommand", () => {
  let command: AddAccountCommand;
  const refresh = vi.fn<Poller["refresh"]>(async () => {});

  beforeEach(() => {
    fakeWindow.createdTerminals.length = 0;
    command = createAddAccountCommand({
      client: { resolveExecutable: () => "cswap" } as CswapClient,
      poller: { refresh } as unknown as Poller,
      log: () => {},
    });
  });

  afterEach(() => command.dispose());

  it("adds an account, whatever arguments the command gets", async () => {
    await vscode.commands.executeCommand(COMMAND_ADD_ACCOUNT, 2);
    expect(shellArgs(0)).toEqual(["login"]);
  });

  it("signs in again to the account with the number it gets", async () => {
    await vscode.commands.executeCommand(COMMAND_SIGN_IN_AGAIN, 2);
    expect(shellArgs(0)).toEqual(["login", "2"]);
  });

  it("shows the open terminal rather than opening another", async () => {
    await vscode.commands.executeCommand(COMMAND_ADD_ACCOUNT);
    await vscode.commands.executeCommand(COMMAND_SIGN_IN_AGAIN, 2);
    expect(fakeWindow.createdTerminals).toHaveLength(1);
    expect(fakeWindow.createdTerminals[0]?.shown).toBe(2);
  });

  it("refreshes when the terminal closes", async () => {
    await vscode.commands.executeCommand(COMMAND_ADD_ACCOUNT);
    fakeWindow.closeTerminal(fakeWindow.createdTerminals[0]!, 0);
    expect(refresh).toHaveBeenCalled();
  });

  it("unregisters both commands when disposed", () => {
    command.dispose();
    expect(fakeCommands.isRegistered(COMMAND_ADD_ACCOUNT)).toBe(false);
    expect(fakeCommands.isRegistered(COMMAND_SIGN_IN_AGAIN)).toBe(false);
    command = { run: () => {}, dispose: () => {} };
  });
});
