import type { Poller } from "@/status/poller";

/** Creates the handler of the refresh command. */
export const createRefreshCommand =
  (poller: Poller) => async (): Promise<void> => {
    await poller.refresh({ manual: true });
  };
