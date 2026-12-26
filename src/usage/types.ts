/** Token counts of one request, as Claude Code logs them. */
export type TokenCounts = {
  input: number;
  output: number;
  cacheRead: number;
  /** Tokens written to the 5 minute cache (also used when the split is unknown). */
  cacheWrite5m: number;
  /** Tokens written to the 1 hour cache. */
  cacheWrite1h: number;
  webSearches: number;
};

/** One request to a model, read from a Claude Code log. */
export type UsageRecord = {
  /** Identifies the request, so the same one in two logs is counted once. */
  key: string;
  timestampMs: number;
  model: string;
  sessionId: string;
  /** The folder the session ran in (the last part of its path). */
  project: string;
  tokens: TokenCounts;
};

/** Who a session ran as, from the `session-owner` entry Claude Code writes. */
export type SessionOwner = {
  sessionId: string;
  accountUuid: string;
  organizationUuid: string;
};

/** A title of a session, from an `ai-title` or `custom-title` entry. */
export type SessionTitle = {
  sessionId: string;
  title: string;
  /** The user named the session, which beats a generated title. */
  custom: boolean;
};

/** What the usage of a group of requests adds up to. */
export type UsageTotals = TokenCounts & {
  requests: number;
  /** Estimated cost in US dollars. Counts only requests with a known price. */
  costUsd: number;
  /** Requests whose model has no known price, so they are not in `costUsd`. */
  unpricedRequests: number;
};

/** A time range the dashboard can show. */
export type UsageRange = "7d" | "30d" | "90d" | "all";

export type DayUsage = UsageTotals & {
  /** Local date, `2026-12-09`. */
  date: string;
  /** Cost per model on this day, for the stacked bars. */
  byModel: Record<string, number>;
};

export type ModelUsage = UsageTotals & { model: string };

export type ProjectUsage = UsageTotals & { project: string };

export type SessionUsage = UsageTotals & {
  sessionId: string;
  /** What the session is called, when its log has a title. */
  title?: string | undefined;
  project: string;
  firstMs: number;
  lastMs: number;
  models: string[];
};

/** Everything the dashboard shows from the logs. */
export type UsageSummary = {
  range: UsageRange;
  totals: UsageTotals;
  /** One entry for every day of the range, empty days included. */
  days: DayUsage[];
  models: ModelUsage[];
  projects: ProjectUsage[];
  /** The most expensive sessions of the range. */
  sessions: SessionUsage[];
  sessionCount: number;
};
