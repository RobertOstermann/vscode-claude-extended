import type {
  ColumnDef,
  ColumnVisibilityState,
  FilterFn,
  RowData,
} from "@tanstack/react-table";
import {
  columnFilteringFeature,
  columnVisibilityFeature,
  createColumnHelper,
  createFilteredRowModel,
  createPaginatedRowModel,
  createSortedRowModel,
  filterFn_includesString,
  globalFilteringFeature,
  rowPaginationFeature,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_basic,
  sortFn_datetime,
  sortFn_text,
  tableFeatures,
} from "@tanstack/react-table";
import Fuse from "fuse.js";

/** How loose the fuzzy search is: 0 is exact, 1 matches anything. */
const FUZZY_THRESHOLD = 0.4;

/**
 * Whether text matches a search, allowing typos and parts of words. An empty
 * search matches everything.
 */
export const matchesFuzzy = (text: string, query: string): boolean => {
  const search = query.trim();
  if (search === "") return true;
  // One string against one search: no index to build
  return Fuse.match(search, text, {
    threshold: FUZZY_THRESHOLD,
    ignoreLocation: true,
  }).isMatch;
};

/** The global filter of a `DataTable`: a fuzzy search over the cells of a row. */
const fuzzyFilter: FilterFn<any, any> = (row, columnId, value) =>
  typeof value !== "string" ||
  matchesFuzzy(String(row.getValue(columnId) ?? ""), value);

/**
 * The TanStack Table features of every `DataTable`. Table v9 only has the APIs
 * of the features that are registered. The `filterFns` and `sortFns` are the
 * ones `"auto"` can pick.
 */
export const dataTableFeatures = tableFeatures({
  columnFilteringFeature,
  globalFilteringFeature,
  columnVisibilityFeature,
  rowSortingFeature,
  rowPaginationFeature,
  filteredRowModel: createFilteredRowModel(),
  sortedRowModel: createSortedRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
  filterFns: { fuzzy: fuzzyFilter, includesString: filterFn_includesString },
  sortFns: {
    alphanumeric: sortFn_alphanumeric,
    basic: sortFn_basic,
    datetime: sortFn_datetime,
    text: sortFn_text,
  },
});

/** The feature set of every `DataTable`. */
export type DataTableFeatures = typeof dataTableFeatures;

/** A column definition for a `DataTable`. */
export type DataTableColumnDef<TData extends RowData> = ColumnDef<
  DataTableFeatures,
  TData,
  any
>;

/** The page sizes a `DataTable` offers. */
export const PAGE_SIZE_OPTIONS = [10, 25, 50, 100];

/** The page size a `DataTable` starts with. */
export const DEFAULT_PAGE_SIZE = 25;

/** Creates a column helper for a `DataTable`. */
export const createDataTableColumnHelper = <TData extends RowData>() =>
  createColumnHelper<DataTableFeatures, TData>();

/** The columns that are always hidden (`meta.hide`), as a visibility state. */
export const getHiddenColumnIds = <TData extends RowData>(
  columns: DataTableColumnDef<TData>[],
): ColumnVisibilityState =>
  Object.fromEntries(
    columns
      .filter((column) => column.meta?.hide)
      .map((column) => column.id)
      .filter((id): id is string => id !== undefined)
      .map((id) => [id, false]),
  );
