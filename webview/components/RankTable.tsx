import { DataTable } from "@webview/components/table/DataTable";
import type { DataTableColumnDef } from "@webview/lib/dataTable";
import { createDataTableColumnHelper } from "@webview/lib/dataTable";
import {
  formatCompact,
  formatCost,
  formatDateTime,
  formatInteger,
} from "@webview/lib/format";
import { useI18n } from "@webview/lib/I18n";
import { useMemo } from "react";

import { totalTokens } from "@/usage/aggregate";
import type { UsageTotals } from "@/usage/types";

/** One row of a table: a model, a project, or a session. */
export type RankRow = {
  key: string;
  name: string;
  detail?: string | undefined;
  totals: UsageTotals;
  /** When the group was last used, for sessions. */
  lastMs?: number | undefined;
};

const columnHelper = createDataTableColumnHelper<RankRow>();

/** The cost of a row, or a dash when none of it has a known price. */
const CostCell = ({ totals }: { totals: UsageTotals }) => {
  const { t, locale } = useI18n();
  if (totals.costUsd === 0 && totals.unpricedRequests > 0) {
    return <span title={t("noPrice")}>—</span>;
  }
  return <>{formatCost(totals.costUsd, locale)}</>;
};

/**
 * A `DataTable` of groups, with their requests, tokens, and cost. The cost has
 * a bar, drawn against the highest cost of the table. Sorted by cost at first.
 */
export const RankTable = ({
  rows,
  nameLabel,
  searchLabel,
  title,
  pagination = true,
}: {
  rows: RankRow[];
  nameLabel: string;
  /** The placeholder of the search box. */
  searchLabel: string;
  title?: string;
  pagination?: boolean;
}) => {
  const { t, locale } = useI18n();
  const highest = Math.max(0, ...rows.map((row) => row.totals.costUsd));
  const hasLastActive = rows.some((row) => row.lastMs !== undefined);

  const columns = useMemo<DataTableColumnDef<RankRow>[]>(
    () => [
      columnHelper.accessor("name", {
        id: "name",
        header: nameLabel,
        sortFn: "text",
        cell: ({ row }) => (
          <div className="min-w-0">
            <p className="truncate font-medium">{row.original.name}</p>
            {row.original.detail && (
              <p className="truncate text-[11px] text-muted-foreground">
                {row.original.detail}
              </p>
            )}
          </div>
        ),
      }),
      // Not shown (it is in the name cell), but searched
      columnHelper.accessor((row) => row.detail ?? "", {
        id: "detail",
        header: "",
        enableSorting: false,
        meta: { hide: true, search: true },
      }),
      ...(hasLastActive
        ? [
            columnHelper.accessor((row) => row.lastMs ?? 0, {
              id: "lastActive",
              header: t("lastActive"),
              enableGlobalFilter: false,
              meta: { alignEnd: true, className: "w-44" },
              cell: ({ row }) =>
                row.original.lastMs === undefined
                  ? ""
                  : formatDateTime(row.original.lastMs, locale),
            }),
          ]
        : []),
      columnHelper.accessor((row) => row.totals.requests, {
        id: "requests",
        header: t("requests"),
        enableGlobalFilter: false,
        meta: { alignEnd: true, className: "w-24" },
        cell: ({ row }) => formatInteger(row.original.totals.requests, locale),
      }),
      columnHelper.accessor((row) => totalTokens(row.totals), {
        id: "tokens",
        header: t("tokens"),
        enableGlobalFilter: false,
        meta: { alignEnd: true, className: "w-24" },
        cell: ({ row }) =>
          formatCompact(totalTokens(row.original.totals), locale),
      }),
      columnHelper.accessor((row) => row.totals.costUsd, {
        id: "cost",
        header: t("cost"),
        enableGlobalFilter: false,
        meta: { alignEnd: true, className: "w-36" },
        cell: ({ row }) => (
          <div className="ml-auto w-28">
            <CostCell totals={row.original.totals} />
            <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-chart-1"
                style={{
                  width: `${highest > 0 ? (row.original.totals.costUsd / highest) * 100 : 0}%`,
                }}
              />
            </div>
          </div>
        ),
      }),
    ],
    [nameLabel, hasLastActive, t, locale, highest],
  );

  return (
    <DataTable
      title={title}
      columns={columns}
      data={rows}
      features={{ filter: searchLabel, pagination }}
      initialSorting={[{ id: "cost", desc: true }]}
    />
  );
};
