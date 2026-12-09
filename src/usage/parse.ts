import type { SessionOwner, TokenCounts, UsageRecord } from "@/usage/types";

/** Pure parsing of Claude Code log lines. This does not import `vscode`. */

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const count = (value: unknown): number =>
  typeof value === "number" && Number.isFinite(value) && value > 0 ? value : 0;

/** The last part of a path, for either kind of separator. */
const baseName = (path: string): string =>
  path.split(/[\\/]/).filter(Boolean).pop() ?? path;

/** Reads the token counts of the `usage` object of a message. */
export const parseTokens = (usage: Record<string, unknown>): TokenCounts => {
  const cache = isObject(usage.cache_creation) ? usage.cache_creation : {};
  const written = count(usage.cache_creation_input_tokens);
  const write5m = count(cache.ephemeral_5m_input_tokens);
  const write1h = count(cache.ephemeral_1h_input_tokens);
  const server = isObject(usage.server_tool_use) ? usage.server_tool_use : {};
  return {
    input: count(usage.input_tokens),
    output: count(usage.output_tokens),
    cacheRead: count(usage.cache_read_input_tokens),
    // Without the split, everything counts as a 5 minute write
    cacheWrite5m: write5m + write1h > 0 ? write5m : written,
    cacheWrite1h: write1h,
    webSearches: count(server.web_search_requests),
  };
};

/**
 * Reads one line of a log. Returns undefined for everything that is not a
 * request with token counts: user messages, tool results, other entries, and
 * lines that are not valid JSON.
 */
export const parseLogLine = (
  line: string,
  fallbackProject: string,
): UsageRecord | undefined => {
  // Most lines are not requests. Skip them before the (slow) JSON parse.
  if (!line.includes('"output_tokens"')) return undefined;
  let entry: unknown;
  try {
    entry = JSON.parse(line);
  } catch {
    return undefined;
  }
  if (!isObject(entry) || !isObject(entry.message)) return undefined;
  const { message } = entry;
  if (!isObject(message.usage)) return undefined;

  const model = typeof message.model === "string" ? message.model : undefined;
  if (!model || model.startsWith("<")) return undefined;
  const timestampMs =
    typeof entry.timestamp === "string" ? Date.parse(entry.timestamp) : NaN;
  if (Number.isNaN(timestampMs)) return undefined;

  const tokens = parseTokens(message.usage);
  const sessionId =
    typeof entry.sessionId === "string" ? entry.sessionId : "unknown";
  const messageId = typeof message.id === "string" ? message.id : undefined;
  const requestId =
    typeof entry.requestId === "string" ? entry.requestId : undefined;
  const uuid = typeof entry.uuid === "string" ? entry.uuid : undefined;
  const key = messageId
    ? `${messageId}:${requestId ?? ""}`
    : (uuid ?? `${sessionId}:${timestampMs}`);

  return {
    key,
    timestampMs,
    model,
    sessionId,
    project:
      typeof entry.cwd === "string" && entry.cwd.length > 0
        ? baseName(entry.cwd)
        : fallbackProject,
    tokens,
  };
};

/**
 * Reads a `session-owner` line: which account and organization a session ran
 * as. Returns undefined for every other line.
 */
export const parseSessionOwner = (line: string): SessionOwner | undefined => {
  if (!line.includes('"session-owner"')) return undefined;
  let entry: unknown;
  try {
    entry = JSON.parse(line);
  } catch {
    return undefined;
  }
  if (!isObject(entry) || entry.type !== "session-owner") return undefined;
  const { sessionId, accountUuid, organizationUuid } = entry;
  if (
    typeof sessionId !== "string" ||
    typeof accountUuid !== "string" ||
    typeof organizationUuid !== "string"
  ) {
    return undefined;
  }
  return { sessionId, accountUuid, organizationUuid };
};

/**
 * Claude Code writes a request again for every content block it streams, with
 * the same message id. Keeps one record for each key: the one with the most
 * output tokens, which is the complete one.
 */
export const dedupeRecords = (
  records: Iterable<UsageRecord>,
): UsageRecord[] => {
  const byKey = new Map<string, UsageRecord>();
  for (const record of records) {
    const existing = byKey.get(record.key);
    if (!existing || record.tokens.output >= existing.tokens.output) {
      byKey.set(record.key, record);
    }
  }
  return [...byKey.values()];
};
