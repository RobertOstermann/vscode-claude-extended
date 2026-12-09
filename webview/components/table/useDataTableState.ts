import type { RowData, SortingState } from "@tanstack/react-table";
import { useTable } from "@tanstack/react-table";
import type { DataTableColumnDef } from "@webview/lib/dataTable";
import {
  dataTableFeatures,
  DEFAULT_PAGE_SIZE,
  getHiddenColumnIds,
} from "@webview/lib/dataTable";

/** The optional parts of a `DataTable`, as its `features` prop takes them. */
export type DataTableFeatureOptions = {
  /** The placeholder of the search box, or `false` for no search. */
  filter?: string | false;
  /** Splits the rows into pages. Defaults to `true`. */
  pagination?: boolean;
  /** Shows the number of rows. Defaults to `true`. */
  rowCount?: boolean;
};

type Options<TData extends RowData> = {
  columns: DataTableColumnDef<TData>[];
  data: TData[];
  features: DataTableFeatureOptions;
  initialSorting?: SortingState;
};

/**
 * The state behind a `DataTable`: resolves the `features` defaults and builds
 * the table. A hidden column (`meta.hide`) stays out of the table, but is still
 * searched when it has `meta.search`.
 *
 * `useTable` returns a new `table` on every state change, so the components
 * that get it as a prop draw again with it.
 */
export const useDataTableState = <TData extends RowData>(
  options: Options<TData>,
) => {
  const { columns, data, features, initialSorting = [] } = options;
  const { filter = false, pagination = true, rowCount = true } = features;

  const processedColumns = columns.map((column) =>
    column.meta?.hide && !column.meta.search
      ? { ...column, enableGlobalFilter: false }
      : column,
  );
  const hiddenColumnIds = getHiddenColumnIds(columns);

  const table = useTable({
    features: dataTableFeatures,
    data,
    columns: processedColumns,
    enableHiding: false,
    enableGlobalFilter: filter !== false,
    globalFilterFn: "fuzzy",
    manualPagination: !pagination,
    initialState: {
      columnVisibility: hiddenColumnIds,
      pagination: { pageIndex: 0, pageSize: DEFAULT_PAGE_SIZE },
      sorting: initialSorting,
    },
  });

  return { table, features: { filter, rowCount }, isPaginated: pagination };
};
