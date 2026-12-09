import { SearchInput } from "@webview/components/table/SearchInput";
import { useI18n } from "@webview/lib/I18n";

type Props = {
  /** The search placeholder, or `false` for no search. */
  filter: string | false;
  globalFilter: string;
  onGlobalFilterChange: (value: string) => void;
  /** The number of rows to show, or `undefined` to hide it. */
  rowCount: number | undefined;
};

/** The controls above a `DataTable`: the search and the row count. */
export const DataTableToolbar = ({
  filter,
  globalFilter,
  onGlobalFilterChange,
  rowCount,
}: Props) => {
  const { t } = useI18n();
  if (!filter && rowCount === undefined) return null;
  return (
    <div className="flex w-full flex-wrap items-center gap-3">
      <div className="flex flex-1 flex-wrap items-center gap-3">
        {filter && (
          <SearchInput
            value={globalFilter}
            onChange={onGlobalFilterChange}
            placeholder={filter}
          />
        )}
      </div>
      {rowCount !== undefined && (
        <p className="text-xs text-nowrap text-muted-foreground tabular-nums">
          {t("rowCount", rowCount)}
        </p>
      )}
    </div>
  );
};
