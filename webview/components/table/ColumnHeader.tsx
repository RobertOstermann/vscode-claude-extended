import type { Header, RowData } from "@tanstack/react-table";
import { flexRender, Subscribe } from "@tanstack/react-table";
import { Button } from "@webview/components/ui/Button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@webview/components/ui/DropdownMenu";
import { cn } from "@webview/lib/cn";
import type { DataTableFeatures } from "@webview/lib/dataTable";
import { useI18n } from "@webview/lib/I18n";
import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide-react";

type Props<TData extends RowData, TValue> = {
  header: Header<DataTableFeatures, TData, TValue>;
};

/**
 * A column heading. A column that can sort opens a menu: ascending, descending,
 * none.
 */
export const ColumnHeader = <TData extends RowData, TValue>({
  header,
}: Props<TData, TValue>) => {
  const { column } = header;
  const { t } = useI18n();
  const alignEnd = column.columnDef.meta?.alignEnd === true;
  const element = flexRender(column.columnDef.header, header.getContext());

  if (!column.getCanSort()) {
    return (
      <div className={cn("font-medium", alignEnd && "text-end")}>{element}</div>
    );
  }

  return (
    <div className={cn("flex items-center", alignEnd && "justify-end")}>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              size="sm"
              className={cn(
                "h-7 px-2 data-popup-open:bg-accent",
                alignEnd ? "-me-2" : "-ms-2",
              )}
            />
          }
        >
          {element}
          {/* Reads of the column are not tracked, so follow the sorting state to
              keep the icon current. */}
          <Subscribe
            source={column.table.store}
            selector={(state) => state.sorting}
          >
            {() =>
              column.getIsSorted() === "desc" ? (
                <ArrowDown />
              ) : column.getIsSorted() === "asc" ? (
                <ArrowUp />
              ) : (
                <ChevronsUpDown className="opacity-50" />
              )
            }
          </Subscribe>
        </DropdownMenuTrigger>
        <DropdownMenuContent align={alignEnd ? "end" : "start"}>
          <DropdownMenuItem onClick={() => column.toggleSorting(false)}>
            <ArrowUp />
            {t("sortAsc")}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => column.toggleSorting(true)}>
            <ArrowDown />
            {t("sortDesc")}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => column.clearSorting()}>
            <ChevronsUpDown />
            {t("sortNone")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
};
