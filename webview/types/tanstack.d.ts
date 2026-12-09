import type { CellData, RowData, TableFeatures } from "@tanstack/react-table";

// The interfaces are declared in table-core, so augment that. The type
// parameters must match the declaration exactly to merge, even when unused.
declare module "@tanstack/table-core" {
  /* eslint-disable @typescript-eslint/no-unused-vars */
  interface ColumnMeta<
    in out TFeatures extends TableFeatures,
    in out TData extends RowData,
    TValue extends CellData = CellData,
  > {
    /** The class applied to the column's header */
    className?: string;
    /** The class applied to the column's cells */
    columnClassName?: string;
    /** Aligns the header and the cells to the end, for numbers */
    alignEnd?: boolean;
    /** Hide the column. It can still be searched with `search`. */
    hide?: boolean;
    /**
     * Keep a hidden column in the table's search, for text shown in another
     * cell
     */
    search?: boolean;
  }
  /* eslint-enable @typescript-eslint/no-unused-vars */
}
