import type { z } from "zod";

import type { KNOWN_USAGE_STATUSES, listSchema } from "@/cswap/schema";

/** The `schemaVersion` this extension was written against. */
export const SUPPORTED_SCHEMA_VERSION = 1;

/** The result of `cswap list --json`. */
export type CswapList = z.infer<typeof listSchema>;

/** One account in the list. */
export type CswapAccount = CswapList["accounts"][number];

/** The usage of an account: the 5 hour and 7 day windows. */
export type CswapUsage = NonNullable<CswapAccount["usage"]>;

/** One usage window, such as the 5 hour or 7 day limit. */
export type CswapWindow = NonNullable<CswapUsage["fiveHour"]>;

/** The status of an account's usage. `unknown` is a status we do not know. */
export type UsageStatus = (typeof KNOWN_USAGE_STATUSES)[number] | "unknown";

/** The ways a cswap call can fail. */
export type CswapErrorKind =
  /** The executable could not be found. */
  | "not-installed"
  /** cswap did not answer in time. */
  | "timeout"
  /** cswap answered with something that is not the expected JSON. */
  | "bad-output"
  /** cswap works, but has no accounts. */
  | "no-accounts"
  /** cswap ran and reported an error, or exited with a failure. */
  | "failed";
