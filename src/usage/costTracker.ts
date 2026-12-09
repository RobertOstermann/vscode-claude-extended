import { toErrorMessage } from "@/common/errors";
import type { CswapList } from "@/cswap/types";
import { toAttributionAccount } from "@/usage/attribution";
import type { CostSummary } from "@/usage/costs";
import { summarizeCosts } from "@/usage/costs";
import type { UsageScanner } from "@/usage/scanner";

/**
 * Works out the estimated costs the status bar tooltip shows, from the logs.
 * The scanner only reads the logs that changed. This does not import `vscode`.
 */
export type CostTracker = {
  /**
   * Reads the logs and returns the costs of the accounts of `list`, or
   * undefined when the logs could not be read (the error is logged).
   */
  compute: (list: CswapList | undefined) => Promise<CostSummary | undefined>;
};

export const createCostTracker = (options: {
  scanner: Pick<UsageScanner, "scan">;
  log?: (message: string) => void;
  now?: () => number;
}): CostTracker => ({
  compute: async (list) => {
    try {
      const { records, owners } = await options.scanner.scan();
      return summarizeCosts(
        records,
        owners,
        (list?.accounts ?? []).map(toAttributionAccount),
        (options.now ?? Date.now)(),
      );
    } catch (error) {
      options.log?.(`Could not read the usage logs: ${toErrorMessage(error)}`);
      return undefined;
    }
  },
});
