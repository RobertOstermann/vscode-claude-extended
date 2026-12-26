import { CostCell } from "@webview/components/CostCell";
import { ShareBar } from "@webview/components/ShareBar";
import { DataTable } from "@webview/components/table/DataTable";
import { seriesColor } from "@webview/lib/colors";
import type { DataTableColumnDef } from "@webview/lib/dataTable";
import { createDataTableColumnHelper } from "@webview/lib/dataTable";
import {
  formatCompact,
  formatDateTime,
  formatInteger,
  share,
} from "@webview/lib/format";
import { useI18n } from "@webview/lib/I18n";
import { useMemo } from "react";

import { totalTokens } from "@/usage/aggregate";
import type { UsageTotals } from "@/usage/types";

/** One row of a table: a model, a project, or a session. */
export type RankRow = {
  key: string;
  name: string;
  /** The folder a session ran in, in its own column. */
  project?: string | undefined;
  detail?: string | undefined;
  totals: UsageTotals;
  /** When the group was last used, for sessions. */
  lastMs?: number | undefined;
};

const columnHelper = createDataTableColumnHelper<RankRow>();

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
  tableClassName,
}: {
  rows: RankRow[];
  nameLabel: string;
  /** The placeholder of the search box. */
  searchLabel: string;
  title?: string;
  pagination?: boolean;
  tableClassName?: string;
}) => {
  const { t, locale } = useI18n();
  const highest = Math.max(0, ...rows.map((row) => row.totals.costUsd));
  const hasLastActive = rows.some((row) => row.lastMs !== undefined);

  const hasProject = rows.some((row) => row.project !== undefined);

  const columns = useMemo<DataTableColumnDef<RankRow>[]>(
    () => [
      ...(hasProject
        ? [
            columnHelper.accessor((row) => row.project ?? "", {
              id: "project",
              header: t("project"),
              sortFn: "text",
              meta: { className: "w-40" },
              cell: ({ row }) => (
                <p className="truncate" title={row.original.project}>
                  {row.original.project}
                </p>
              ),
            }),
          ]
        : []),
      columnHelper.accessor("name", {
        id: "name",
        header: nameLabel,
        sortFn: "text",
        cell: ({ row }) => (
          <div className="min-w-0">
            <p className="truncate font-medium" title={row.original.name}>
              {row.original.name}
            </p>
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
            <ShareBar
              className="mt-1 h-1"
              percent={share(row.original.totals.costUsd, highest)}
              color={seriesColor(0)}
            />
          </div>
        ),
      }),
    ],
    [nameLabel, hasProject, hasLastActive, t, locale, highest],
  );

  return (
    <DataTable
      title={title}
      tableClassName={tableClassName}
      columns={columns}
      data={rows}
      features={{ filter: searchLabel, pagination }}
      initialSorting={[{ id: "cost", desc: true }]}
    />
  );
};
