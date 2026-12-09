import type { z } from "zod";

/**
 * An optional value that is treated as missing when it does not parse, so one
 * odd field does not throw away everything around it.
 */
export const lenient = <T extends z.ZodType>(schema: T) =>
  schema.nullish().catch(undefined);
