import { describe, expect, it, vi } from "vitest";
import * as vscode from "vscode";

import { COMMAND_REFRESH } from "@/commands/ids";
import { createRefreshCommand } from "@/commands/refresh";
import type { Poller } from "@/status/poller";
import { commands as fakeCommands } from "~/mocks/vscode";

describe("createRefreshCommand", () => {
  it("registers the command, which refreshes as a manual refresh", async () => {
    const refresh = vi.fn<Poller["refresh"]>(async () => {});
    const command = createRefreshCommand({ refresh } as unknown as Poller);

    await vscode.commands.executeCommand(COMMAND_REFRESH);
    expect(refresh).toHaveBeenCalledWith({ manual: true });

    command.dispose();
    expect(fakeCommands.isRegistered(COMMAND_REFRESH)).toBe(false);
  });
});
