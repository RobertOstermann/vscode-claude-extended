import { describe, expect, it } from "vitest";

import { CswapError } from "@/cswap/errors";
import type { CswapErrorKind } from "@/cswap/types";
import {
  describeAccountStatus,
  describeCswapFailure,
  describeError,
  describeProblem,
  describeUnknownReason,
} from "@/messages/describeError";
import { loadList } from "~/helpers";

describe("describeCswapFailure", () => {
  it.each<[CswapErrorKind, string]>([
    ["not-installed", "cswap was not found."],
    ["timeout", "cswap took too long to answer."],
    [
      "bad-output",
      "cswap printed something unexpected. See the log for details.",
    ],
    ["no-accounts", "cswap has no accounts yet."],
  ])("describes %s in words", (kind, expected) => {
    expect(describeCswapFailure(kind, "raw message")).toBe(expected);
  });

  it("passes on cswap's own message for a failure it reported", () => {
    expect(describeCswapFailure("failed", "Account 3 not found")).toBe(
      "Account 3 not found",
    );
  });
});

describe("describeError", () => {
  it("describes a CswapError by its kind", () => {
    expect(describeError(new CswapError("timeout", "raw"))).toBe(
      "cswap took too long to answer.",
    );
  });

  it("uses the message of any other error", () => {
    expect(describeError(new Error("oops"))).toBe("oops");
  });

  it("copes with something that is not an error", () => {
    expect(describeError("text")).toBe("text");
  });
});

describe("describeProblem", () => {
  it("says how to install cswap when it is missing", () => {
    expect(describeProblem({ kind: "not-installed", message: "x" })).toBe(
      "cswap was not found. It can be installed with `uv tool install claude-swap` (or `pipx install claude-swap`).",
    );
  });

  it("says how to add an account when there is none", () => {
    expect(describeProblem({ kind: "no-accounts", message: "x" })).toContain(
      "`cswap add`",
    );
  });

  it("quotes cswap's own message", () => {
    expect(
      describeProblem({ kind: "failed", message: "a*b" }, (text) =>
        text.replace("*", "\\*"),
      ),
    ).toBe("Could not reach cswap: a\\*b");
  });
});

describe("describeUnknownReason", () => {
  it.each([
    ["reset", "reset, waiting for a new reading"],
    ["too-old", "reading too old"],
    ["missing", "unknown"],
    [undefined, "unknown"],
  ] as const)("describes %s", (reason, expected) => {
    expect(describeUnknownReason(reason)).toBe(expected);
  });
});

describe("describeAccountStatus", () => {
  const nowMs = Date.parse("2026-12-09T15:36:45Z");
  const [active, inactive] = loadList("list-ok.json").accounts;
  const describeStatus = (
    account: typeof active,
    quote?: (text: string) => string,
  ) => describeAccountStatus(account!, nowMs, "en-US", quote);

  it("says nothing when the usage is there", () => {
    expect(describeStatus({ ...active!, usageStatus: "ok" })).toBeUndefined();
  });

  it("gives a hint for an inactive account, and a note for the active one", () => {
    const unavailable = {
      usageStatus: "unavailable",
      usageError: null,
    } as const;
    expect(describeStatus({ ...inactive!, ...unavailable })).toEqual({
      tone: "muted",
      text: "Usage shows while active.",
    });
    expect(describeStatus({ ...active!, ...unavailable })).toEqual({
      tone: "info",
      text: "Usage unavailable.",
    });
  });

  it("quotes the error from cswap", () => {
    expect(
      describeStatus(
        { ...active!, usageStatus: "unavailable", usageError: "x_y" },
        (text) => `<${text}>`,
      )?.text,
    ).toBe("Usage unavailable (<x_y>).");
  });

  it("offers to sign in again when the login expired", () => {
    expect(
      describeStatus({ ...active!, usageStatus: "relogin_required" }),
    ).toEqual({ tone: "error", text: "Login expired.", action: "signIn" });
  });
});
