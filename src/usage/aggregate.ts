import { startOfDay } from "@/common/time";
import { estimateCost } from "@/usage/pricing";
import type {
  DayUsage,
  ModelUsage,
  ProjectUsage,
  SessionUsage,
  UsageRange,
  UsageRecord,
  UsageSummary,
  UsageTotals,
} from "@/usage/types";

/** Pure grouping of requests into what the dashboard shows. */

/** How many sessions the summary lists. The dashboard searches in these. */
export const MAX_SESSIONS = 500;

const RANGE_DAYS: Record<Exclude<UsageRange, "all">, number> = {
  "7d": 7,
  "30d": 30,
  "90d": 90,
};

export const emptyTotals = (): UsageTotals => ({
  input: 0,
  output: 0,
  cacheRead: 0,
  cacheWrite5m: 0,
  cacheWrite1h: 0,
  webSearches: 0,
  requests: 0,
  costUsd: 0,
  unpricedRequests: 0,
});

/** Adds a request to totals, and returns its cost (undefined when unpriced). */
const addRecord = (
  totals: UsageTotals,
  record: UsageRecord,
): number | undefined => {
  const { tokens } = record;
  totals.input += tokens.input;
  totals.output += tokens.output;
  totals.cacheRead += tokens.cacheRead;
  totals.cacheWrite5m += tokens.cacheWrite5m;
  totals.cacheWrite1h += tokens.cacheWrite1h;
  totals.webSearches += tokens.webSearches;
  totals.requests += 1;
  const cost = estimateCost(record.model, tokens);
  if (cost === undefined) totals.unpricedRequests += 1;
  else totals.costUsd += cost;
  return cost;
};

/** The value of a key, after adding a new one when the map has none. */
const getOrCreate = <K, V>(map: Map<K, V>, key: K, create: () => V): V => {
  let value = map.get(key);
  if (value === undefined) {
    value = create();
    map.set(key, value);
  }
  return value;
};

/** The local date of a time, for example `2026-12-09`. */
export const dateKey = (timeMs: number): string => {
  const date = new Date(timeMs);
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
};

/** Every local date from `start` to `end`, both included. */
const eachDay = (start: Date, end: Date): string[] => {
  const dates: string[] = [];
  for (
    let day = new Date(start);
    day <= end;
    day = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1)
  ) {
    dates.push(dateKey(day.getTime()));
  }
  return dates;
};

/** Groups requests (already without duplicates) for a range that ends now. */
export const summarize = (
  records: readonly UsageRecord[],
  range: UsageRange,
  nowMs: number,
  titles: ReadonlyMap<string, string> = new Map(),
): UsageSummary => {
  const today = startOfDay(nowMs);
  const first =
    range === "all"
      ? startOfDay(
          records.reduce(
            (min, record) => Math.min(min, record.timestampMs),
            nowMs,
          ),
        )
      : new Date(
          today.getFullYear(),
          today.getMonth(),
          today.getDate() - (RANGE_DAYS[range] - 1),
        );

  const totals = emptyTotals();
  const days = new Map<string, DayUsage>(
    eachDay(first, today).map((date) => [
      date,
      { ...emptyTotals(), date, byModel: {} },
    ]),
  );
  const models = new Map<string, ModelUsage>();
  const projects = new Map<string, ProjectUsage>();
  const sessions = new Map<string, SessionUsage>();

  for (const record of records) {
    if (record.timestampMs < first.getTime()) continue;
    const day = days.get(dateKey(record.timestampMs));
    if (!day) continue; // after today, for example a clock that is off

    const cost = addRecord(totals, record);
    addRecord(day, record);
    if (cost !== undefined) {
      day.byModel[record.model] = (day.byModel[record.model] ?? 0) + cost;
    }

    addRecord(
      getOrCreate(models, record.model, () => ({
        ...emptyTotals(),
        model: record.model,
      })),
      record,
    );
    addRecord(
      getOrCreate(projects, record.project, () => ({
        ...emptyTotals(),
        project: record.project,
      })),
      record,
    );

    const session = getOrCreate(sessions, record.sessionId, () => ({
      ...emptyTotals(),
      sessionId: record.sessionId,
      title: titles.get(record.sessionId),
      project: record.project,
      firstMs: record.timestampMs,
      lastMs: record.timestampMs,
      models: [],
    }));
    addRecord(session, record);
    session.firstMs = Math.min(session.firstMs, record.timestampMs);
    session.lastMs = Math.max(session.lastMs, record.timestampMs);
    if (!session.models.includes(record.model)) {
      session.models.push(record.model);
    }
  }

  const byCost = <T extends UsageTotals>(a: T, b: T): number =>
    b.costUsd - a.costUsd || b.requests - a.requests;

  return {
    range,
    totals,
    days: [...days.values()],
    models: [...models.values()].sort(byCost),
    projects: [...projects.values()].sort(byCost),
    sessions: [...sessions.values()].sort(byCost).slice(0, MAX_SESSIONS),
    sessionCount: sessions.size,
  };
};

/** All tokens of a group, for display. */
export const totalTokens = (totals: UsageTotals): number =>
  totals.input +
  totals.output +
  totals.cacheRead +
  totals.cacheWrite5m +
  totals.cacheWrite1h;
