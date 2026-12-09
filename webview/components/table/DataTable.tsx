import type { RowData, SortingState } from "@tanstack/react-table";
import { DataTableRows } from "@webview/components/table/DataTableRows";
import { DataTableToolbar } from "@webview/components/table/DataTableToolbar";
import { Pagination } from "@webview/components/table/Pagination";
import type { DataTableFeatureOptions } from "@webview/components/table/useDataTableState";
import { useDataTableState } from "@webview/components/table/useDataTableState";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@webview/components/ui/Card";
import type { DataTableColumnDef } from "@webview/lib/dataTable";
import { PAGE_SIZE_OPTIONS } from "@webview/lib/dataTable";
import type { ReactNode } from "react";
import { useLayoutEffect, useRef, useState } from "react";

/** The rows scroll inside their box from this height, in pixels. */
const MAX_TABLE_HEIGHT = 560;

type DataTableProps<TData extends RowData> = {
  columns: DataTableColumnDef<TData>[];
  data: TData[];
  /** A heading for the card. */
  title?: string;
  /** Controls beside the search. */
  toolbar?: ReactNode;
  features?: DataTableFeatureOptions;
  /** How the rows start out sorted. */
  initialSorting?: SortingState;
  /** Shown when there is no data at all, rather than no search results. */
  emptyText?: string;
};

/**
 * A table with sorting, a fuzzy search, a row count, and pages, in a card. The
 * columns come from `DataTableColumnDef`s, which can hide a column
 * (`meta.hide`), keep it in the search (`meta.search`), and align it to the end
 * (`meta.alignEnd`).
 */
export const DataTable = <TData extends RowData>({
  columns,
  data,
  title,
  toolbar,
  features = {},
  initialSorting,
  emptyText,
}: DataTableProps<TData>) => {
  const { table, isPaginated, ...state } = useDataTableState({
    columns,
    data,
    features,
    initialSorting,
  });
  const { filter, rowCount } = state.features;
  const globalFilter = String(table.state.globalFilter ?? "");
  const searching = globalFilter.trim() !== "";

  // The height of the whole table is kept while a search shows fewer rows, so
  // the page does not shrink and jump while you type.
  const boxRef = useRef<HTMLDivElement>(null);
  const [lockedHeight, setLockedHeight] = useState<number | undefined>(
    undefined,
  );
  useLayoutEffect(() => {
    if (searching) return;
    const height = boxRef.current?.querySelector("table")?.offsetHeight;
    if (height !== undefined) {
      const next = Math.min(height, MAX_TABLE_HEIGHT);
      setLockedHeight((previous) => (previous === next ? previous : next));
    }
  }, [searching, data, columns, table.state.pagination, table.state.sorting]);

  return (
    <Card>
      {title && (
        <CardHeader>
          <CardTitle>{title}</CardTitle>
        </CardHeader>
      )}
      <CardContent className="flex flex-col gap-3">
        <DataTableToolbar
          filter={filter}
          globalFilter={globalFilter}
          onGlobalFilterChange={(value) => table.setGlobalFilter(value)}
          rowCount={
            rowCount ? table.getFilteredRowModel().rows.length : undefined
          }
        >
          {toolbar}
        </DataTableToolbar>
        <div
          ref={boxRef}
          className="overflow-auto rounded-md border"
          style={{ minHeight: lockedHeight, maxHeight: MAX_TABLE_HEIGHT }}
        >
          <DataTableRows
            table={table}
            emptyText={data.length ? undefined : emptyText}
          />
        </div>
        {isPaginated && (
          <Pagination table={table} pageSizeOptions={PAGE_SIZE_OPTIONS} />
        )}
      </CardContent>
    </Card>
  );
};
