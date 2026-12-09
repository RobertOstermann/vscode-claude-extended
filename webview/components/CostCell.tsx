import { formatCost } from "@webview/lib/format";
import { useI18n } from "@webview/lib/I18n";

import type { UsageTotals } from "@/usage/types";

/** The cost of a group, or a dash when none of it has a known price. */
export const CostCell = ({ totals }: { totals: UsageTotals }) => {
  const { t, locale } = useI18n();
  if (totals.costUsd === 0 && totals.unpricedRequests > 0) {
    return <span title={t("noPrice")}>—</span>;
  }
  return <>{formatCost(totals.costUsd, locale)}</>;
};
