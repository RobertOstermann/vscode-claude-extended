import { z } from "zod";

/**
 * Zod schema for the output of `cswap list --json` (schema version 1).
 *
 * The schema is strict about what the extension cannot work without (account
 * number, email, active flag) and forgiving about everything else: unknown
 * fields are dropped, and optional details that are malformed are treated as
 * missing, so one odd field does not blank the whole status bar.
 */

/** The `usageStatus` values cswap is known to emit. */
export const KNOWN_USAGE_STATUSES = [
  "ok",
  "unavailable",
  "token_expired",
  "relogin_required",
  "keychain_unavailable",
  "foreign_credential",
  "no_credentials",
  "api_key",
] as const;

/** Maps a status from cswap to a known one, or `unknown` for a new one. */
const usageStatusSchema = z.string().transform((status) => {
  const known = KNOWN_USAGE_STATUSES.find((value) => value === status);
  return known ?? ("unknown" as const);
});

/** Optional, and treated as missing when it does not parse. */
const lenient = <T extends z.ZodType>(schema: T) =>
  schema.nullish().catch(undefined);

const windowSchema = z.object({
  /** Percent used (0-100). Null when the API reported no figure. */
  pct: z.number().nullable(),
  resetsAt: lenient(z.string()),
  /** Time until the reset, for example `4h 44m`. */
  countdown: lenient(z.string()),
  /** Local time of the reset, for example `14:09` or `Dec 12 21:59`. */
  clock: lenient(z.string()),
  // Pace fields, only on the weekly windows
  expectedPct: lenient(z.number()),
  aheadOfPace: lenient(z.boolean()),
  projectedExhaustionAt: lenient(z.string()),
  willLastToReset: lenient(z.boolean()),
});

const scopedWindowSchema = windowSchema.extend({
  /** The model the limit applies to. */
  name: z.string(),
});

const usageSchema = z.object({
  fiveHour: lenient(windowSchema),
  sevenDay: lenient(windowSchema),
  scoped: lenient(z.array(scopedWindowSchema)),
});

const planSchema = z.object({
  /** For example `Pro` or `Enterprise`. */
  label: z.string(),
  expired: lenient(z.boolean()),
});

const accountSchema = z.object({
  number: z.number(),
  email: z.string(),
  organizationName: lenient(z.string()),
  /** The organization of the login. The Claude Code logs name it per session. */
  organizationUuid: lenient(z.string()),
  active: z.boolean(),
  alias: lenient(z.string()),
  disabled: lenient(z.boolean()),
  usageStatus: usageStatusSchema,
  usage: lenient(usageSchema),
  /** Why the last usage fetch failed, for example `http-429` or `timeout`. */
  usageError: lenient(z.string()),
  /** While backing off from a failure, when cswap will try again. */
  usageRetryAt: lenient(z.string()),
  usageFetchedAt: lenient(z.string()),
  usageAgeSeconds: lenient(z.number()),
  /** The last good reading, kept while `usage` is null after a failure. */
  lastGoodUsage: lenient(usageSchema),
  lastGoodFetchedAt: lenient(z.string()),
  lastGoodAgeSeconds: lenient(z.number()),
  loginExpiresAt: lenient(z.string()),
  plan: lenient(planSchema),
});

/** The envelope cswap prints when a command fails. */
export const errorEnvelopeSchema = z.object({
  error: z.object({
    type: lenient(z.string()),
    message: z.string(),
  }),
});

/** The `cswap list --json` document. */
export const listSchema = z.object({
  schemaVersion: z.number(),
  activeAccountNumber: lenient(z.number()),
  accounts: z.array(accountSchema),
});
