import type {
  RowData,
  Table as TanstackTableInstance,
} from "@tanstack/react-table";
import { flexRender } from "@tanstack/react-table";
import { ColumnHeader } from "@webview/components/table/ColumnHeader";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@webview/components/ui/Table";
import { cn } from "@webview/lib/cn";
import type { DataTableFeatures } from "@webview/lib/dataTable";
import { useI18n } from "@webview/lib/I18n";
import { SearchX } from "lucide-react";

type Props<TData extends RowData> = {
  /**
   * The table from `useDataTableState`. It is a new object on every state
   * change, which is what draws the rows again.
   */
  table: TanstackTableInstance<DataTableFeatures, TData>;
  /** Replaces "Nothing matches your search.", for a table with no data at all. */
  emptyText?: string | undefined;
};

/**
 * The `<table>` of a `DataTable`: the column headings, which stay at the top
 * while the rows scroll, the rows, and the empty state. The layout is fixed, so
 * the columns do not move while the rows change.
 */
export const DataTableRows = <TData extends RowData>({
  table,
  emptyText,
}: Props<TData>) => {
  const { t } = useI18n();
  const rows = table.getRowModel().rows;
  const columnCount = table.getVisibleLeafColumns().length;

  return (
    <Table className="relative table-fixed min-w-[36rem]">
      <TableHeader className="sticky top-0 z-10 bg-muted">
        {table.getHeaderGroups().map((headerGroup) => (
          <TableRow key={headerGroup.id} className="hover:bg-transparent">
            {headerGroup.headers.map((header) => {
              const meta = header.column.columnDef.meta;
              return (
                <TableHead
                  key={header.id}
                  className={cn(meta?.alignEnd && "text-end", meta?.className)}
                >
                  <ColumnHeader header={header} />
                </TableHead>
              );
            })}
          </TableRow>
        ))}
      </TableHeader>
      <TableBody>
        {rows.length ? (
          rows.map((row) => (
            <TableRow key={row.id}>
              {row.getVisibleCells().map((cell) => {
                const meta = cell.column.columnDef.meta;
                return (
                  <TableCell
                    key={cell.id}
                    className={cn(
                      "overflow-hidden",
                      meta?.alignEnd && "text-end tabular-nums",
                      meta?.columnClassName,
                    )}
                  >
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </TableCell>
                );
              })}
            </TableRow>
          ))
        ) : (
          <TableRow className="hover:bg-transparent">
            <TableCell colSpan={columnCount} className="h-24">
              <div className="flex size-full flex-col items-center justify-center gap-3 text-muted-foreground">
                <SearchX className="size-5" />
                {emptyText ?? t("noMatches")}
              </div>
            </TableCell>
          </TableRow>
        )}
      </TableBody>
    </Table>
  );
};
