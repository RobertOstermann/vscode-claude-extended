import {
  createColumnHelper,
  createSortedRowModel,
  rowSortingFeature,
  sortFn_text,
  tableFeatures,
  useTable,
} from "@tanstack/react-table";
import { Button } from "@webview/components/ui/Button";
import { Input } from "@webview/components/ui/Input";
import { cn } from "@webview/lib/cn";
import {
  formatCompact,
  formatCost,
  formatDateTime,
  formatInteger,
} from "@webview/lib/format";
import { useI18n } from "@webview/lib/I18n";
import { createSearch } from "@webview/lib/search";
import { ArrowDown, ArrowUp, ArrowUpDown, Search, X } from "lucide-react";
import { useMemo, useState } from "react";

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

/**
 * What the table can sort by. Text sorting is the only one that needs a
 * function.
 */
const features = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: { text: sortFn_text },
});

const columnHelper = createColumnHelper<typeof features, RankRow>();

/** The cost of a row, or a dash when none of it has a known price. */
const CostCell = ({ totals }: { totals: UsageTotals }) => {
  const { t, locale } = useI18n();
  if (totals.costUsd === 0 && totals.unpricedRequests > 0) {
    return <span title={t("noPrice")}>—</span>;
  }
  return <>{formatCost(totals.costUsd, locale)}</>;
};

const sortIcon = (direction: false | "asc" | "desc") =>
  direction === "asc" ? (
    <ArrowUp className="size-3" />
  ) : direction === "desc" ? (
    <ArrowDown className="size-3" />
  ) : (
    <ArrowUpDown className="size-3 opacity-40" />
  );

/**
 * A table of groups with sortable columns, the most expensive first. Each cost
 * has a bar, drawn against the highest cost of the table.
 */
export const RankTable = ({
  rows,
  nameLabel,
  searchLabel,
}: {
  rows: RankRow[];
  nameLabel: string;
  /** The placeholder and name of the search box. */
  searchLabel: string;
}) => {
  const { t, locale } = useI18n();
  const [query, setQuery] = useState("");
  const highest = Math.max(0, ...rows.map((row) => row.totals.costUsd));
  const hasLastActive = rows.some((row) => row.lastMs !== undefined);

  // Fuzzy search on the name and the details
  const search = useMemo(() => createSearch(rows), [rows]);
  const visibleRows = useMemo(() => search(query), [search, query]);

  const columns = useMemo(
    () =>
      columnHelper.columns([
        columnHelper.accessor("name", {
          id: "name",
          header: nameLabel,
          sortFn: "text",
          cell: ({ row }) => (
            <div className="max-w-0 min-w-40">
              <p className="truncate font-medium">{row.original.name}</p>
              {row.original.detail && (
                <p className="truncate text-[11px] text-muted-foreground">
                  {row.original.detail}
                </p>
              )}
            </div>
          ),
        }),
        ...(hasLastActive
          ? [
              columnHelper.accessor((row) => row.lastMs ?? 0, {
                id: "lastActive",
                header: t("lastActive"),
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
          cell: ({ row }) =>
            formatInteger(row.original.totals.requests, locale),
        }),
        columnHelper.accessor((row) => totalTokens(row.totals), {
          id: "tokens",
          header: t("tokens"),
          cell: ({ row }) =>
            formatCompact(totalTokens(row.original.totals), locale),
        }),
        columnHelper.accessor((row) => row.totals.costUsd, {
          id: "cost",
          header: t("cost"),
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
      ]),
    [nameLabel, hasLastActive, t, locale, highest],
  );

  const table = useTable({
    features,
    columns,
    data: visibleRows,
    initialState: { sorting: [{ id: "cost", desc: true }] },
    getRowId: (row) => row.key,
    enableSortingRemoval: false,
  });

  return (
    <div className="space-y-3">
      <div className="relative max-w-xs">
        <Search
          aria-hidden={true}
          className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={searchLabel}
          aria-label={searchLabel}
          className="pr-8 pl-8 [&::-webkit-search-cancel-button]:hidden"
        />
        {query !== "" && (
          <Button
            variant="ghost"
            size="icon"
            className="absolute top-0.5 right-0.5 size-7"
            onClick={() => setQuery("")}
            aria-label={t("clearSearch")}
            title={t("clearSearch")}
          >
            <X />
          </Button>
        )}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            {table.getHeaderGroups().map((group) => (
              <tr key={group.id} className="border-b text-muted-foreground">
                {group.headers.map((header) => {
                  const direction = header.column.getIsSorted();
                  const alignRight = header.column.id !== "name";
                  return (
                    <th
                      key={header.id}
                      scope="col"
                      aria-sort={
                        direction === "asc"
                          ? "ascending"
                          : direction === "desc"
                            ? "descending"
                            : "none"
                      }
                      className={cn(
                        "px-3 py-2 font-medium first:pl-0 last:pr-0",
                        alignRight ? "text-right" : "text-left",
                      )}
                    >
                      <button
                        type="button"
                        onClick={header.column.getToggleSortingHandler()}
                        className={cn(
                          "inline-flex items-center gap-1 rounded-sm outline-none hover:text-foreground focus-visible:ring-1 focus-visible:ring-ring",
                          direction && "text-foreground",
                          alignRight && "flex-row-reverse",
                        )}
                      >
                        {sortIcon(direction)}
                        <table.FlexRender header={header} />
                      </button>
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {table.getRowModel().rows.map((row) => (
              <tr key={row.id} className="border-b last:border-0">
                {row.getAllCells().map((cell) => (
                  <td
                    key={cell.id}
                    className={cn(
                      "px-3 py-2 first:pl-0 last:pr-0",
                      cell.column.id === "name"
                        ? "text-left"
                        : "text-right tabular-nums",
                    )}
                  >
                    <table.FlexRender cell={cell} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {visibleRows.length === 0 && (
          <p className="py-6 text-center text-xs text-muted-foreground">
            {t("noMatches")}
          </p>
        )}
      </div>
    </div>
  );
};
