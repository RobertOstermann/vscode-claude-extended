import type { CswapErrorKind } from "@/cswap/types";
import type { LabelKey } from "@/dashboard/labelKeys";
import type { UsageThresholds } from "@/status/thresholds";
import type { CostPeriods } from "@/usage/costs";
import type { UsageRange, UsageSummary } from "@/usage/types";

/**
 * The messages between the extension and the dashboard webview, and the data in
 * them. Types only, so both sides can import this. Times are epoch
 * milliseconds.
 */

/** One limit of an account, for example the 5 hour limit. */
export type DashboardWindow = {
  /** Stable name for the limit: `session`, `weekly`, or `scoped`. */
  id: "session" | "weekly" | "scoped";
  label: string;
  /** The percent used, or undefined when it is not known. */
  pct: number | undefined;
  resetsAtMs: number | undefined;
  /** Why the percent is not known, in words. */
  unknownText: string | undefined;
  expectedPct: number | undefined;
  aheadOfPace: boolean | undefined;
  willLastToReset: boolean | undefined;
  projectedExhaustionAtMs: number | undefined;
};

export type DashboardNotice = {
  tone: "info" | "warning" | "error";
  text: string;
  /** What the button of the notice does. */
  action?: "signIn";
};

export type DashboardAccount = {
  number: number;
  name: string;
  organization: string | undefined;
  plan: string | undefined;
  active: boolean;
  disabled: boolean;
  windows: DashboardWindow[];
  /** Enterprise accounts have no limits, so the cost is shown instead. */
  enterprise: boolean;
  /** The estimated cost of an Enterprise account, once the logs are read. */
  cost: CostPeriods | undefined;
  /** When the numbers were read, if there are numbers. */
  updatedAtMs: number | undefined;
  /** When the reading is from, if it is old. */
  staleSinceMs: number | undefined;
  /** When the login expires, if that is soon enough to mention. */
  loginExpiresAtMs: number | undefined;
  planExpired: boolean;
  notice: DashboardNotice | undefined;
};

/** A problem with cswap itself, with the action that may fix it. */
export type DashboardProblem = {
  kind: CswapErrorKind;
  text: string;
};

/** Everything about the accounts. */
export type DashboardAccounts = {
  loading: boolean;
  refreshing: boolean;
  accounts: DashboardAccount[];
  problem: DashboardProblem | undefined;
  polledAtMs: number | undefined;
  thresholds: UsageThresholds;
};

/** One choice of the account filter. */
export type DashboardAccountOption = { value: string; label: string };

/** The usage from the logs, as the dashboard receives it. */
export type DashboardUsage =
  | { status: "loading" }
  | { status: "error"; message: string }
  | {
      status: "ready";
      summary: UsageSummary;
      scannedAtMs: number;
      /** What the account filter offers, and which choice the summary is for. */
      accountOptions: DashboardAccountOption[];
      accountFilter: string;
    };

/** The state of the "Keep awake" button. */
export type KeepAwakeState = {
  /** Whether the user turned it on. */
  enabled: boolean;
  /** Whether the Mac is being kept awake right now. */
  awake: boolean;
};

/** Texts of the dashboard, translated by the extension. `{0}` marks a value. */
export type DashboardLabels = Record<LabelKey, string>;

/** Messages from the extension to the webview. */
export type HostMessage =
  | {
      type: "init";
      labels: DashboardLabels;
      locale: string;
      range: UsageRange;
    }
  | { type: "accounts"; accounts: DashboardAccounts }
  | { type: "usage"; usage: DashboardUsage }
  /** Only sent where the computer can be kept awake: on a Mac. */
  | { type: "keepAwake"; state: KeepAwakeState };

/** Messages from the webview to the extension. */
export type WebviewMessage =
  | { type: "ready" }
  | { type: "refresh" }
  | { type: "setRange"; range: UsageRange }
  | { type: "setAccountFilter"; filter: string }
  | { type: "setKeepAwake"; enabled: boolean }
  | { type: "switchAccount"; number: number }
  | { type: "signIn"; number: number }
  | { type: "addAccount" }
  | { type: "installCswap" }
  | { type: "showOutput" };

export const USAGE_RANGES: readonly UsageRange[] = ["7d", "30d", "90d", "all"];

/** The range the dashboard shows until one is chosen. */
export const DEFAULT_RANGE: UsageRange = "30d";

/** Whether a value from the webview is one of our messages. */
export const isWebviewMessage = (value: unknown): value is WebviewMessage => {
  if (typeof value !== "object" || value === null) return false;
  const message = value as Record<string, unknown>;
  switch (message.type) {
    case "ready":
    case "refresh":
    case "addAccount":
    case "installCswap":
    case "showOutput":
      return true;
    case "setRange":
      return USAGE_RANGES.includes(message.range as UsageRange);
    case "setAccountFilter":
      return typeof message.filter === "string";
    case "setKeepAwake":
      return typeof message.enabled === "boolean";
    case "switchAccount":
    case "signIn":
      return typeof message.number === "number";
    default:
      return false;
  }
};
