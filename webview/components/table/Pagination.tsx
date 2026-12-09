import type { RowData, Table } from "@tanstack/react-table";
import { Subscribe } from "@tanstack/react-table";
import { Button } from "@webview/components/ui/Button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@webview/components/ui/Select";
import type { DataTableFeatures } from "@webview/lib/dataTable";
import { useI18n } from "@webview/lib/I18n";
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
} from "lucide-react";

type Props<TData extends RowData> = {
  table: Table<DataTableFeatures, TData>;
  /** The page sizes to pick from. */
  pageSizeOptions: number[];
};

/** The page size, the page number, and the buttons to move between pages. */
export const Pagination = <TData extends RowData>({
  table,
  pageSizeOptions,
}: Props<TData>) => {
  const { t } = useI18n();
  const items = pageSizeOptions.map((size) => ({
    value: String(size),
    label: String(size),
  }));

  // Reads of the table are not tracked, so follow the pagination state to keep
  // the page count and the buttons current.
  return (
    <Subscribe source={table.store} selector={(state) => state.pagination}>
      {(pagination) => {
        const pageCount = Math.max(1, table.getPageCount());
        const buttons = [
          {
            label: t("firstPage"),
            icon: <ChevronsLeft />,
            disabled: !table.getCanPreviousPage(),
            run: () => table.firstPage(),
          },
          {
            label: t("previousPage"),
            icon: <ChevronLeft />,
            disabled: !table.getCanPreviousPage(),
            run: () => table.previousPage(),
          },
          {
            label: t("nextPage"),
            icon: <ChevronRight />,
            disabled: !table.getCanNextPage(),
            run: () => table.nextPage(),
          },
          {
            label: t("lastPage"),
            icon: <ChevronsRight />,
            disabled: !table.getCanLastPage(),
            run: () => table.lastPage(),
          },
        ];

        return (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs">
              <p className="text-nowrap text-muted-foreground">
                {t("rowsPerPage")}
              </p>
              <Select
                name="page_size"
                value={String(pagination.pageSize)}
                items={items}
                onValueChange={(value) => {
                  if (value !== null) table.setPageSize(Number(value));
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {items.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center gap-1.5">
              <p className="pe-1 text-xs text-nowrap text-muted-foreground tabular-nums">
                {t("pageOf", pagination.pageIndex + 1, pageCount)}
              </p>
              {buttons.map((button) => (
                <Button
                  key={button.label}
                  variant="outline"
                  size="icon"
                  className="size-8"
                  aria-label={button.label}
                  title={button.label}
                  disabled={button.disabled}
                  onClick={button.run}
                >
                  {button.icon}
                </Button>
              ))}
            </div>
          </div>
        );
      }}
    </Subscribe>
  );
};
