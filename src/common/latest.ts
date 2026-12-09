/**
 * Tells whether a call is still the latest one, so the result of async work
 * that a newer call has replaced can be dropped.
 */
export const createLatest = (): {
  /** Starts a call. The returned function is true while no newer call started. */
  start: () => () => boolean;
} => {
  let current = 0;
  return {
    start: () => {
      current += 1;
      const id = current;
      return () => id === current;
    },
  };
};
