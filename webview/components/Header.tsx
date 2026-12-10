import { Button } from "@webview/components/ui/Button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@webview/components/ui/Select";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@webview/components/ui/ToggleGroup";
import { cn } from "@webview/lib/cn";
import { useI18n } from "@webview/lib/I18n";
import { RefreshCw } from "lucide-react";

import type { LabelKey } from "@/dashboard/labelKeys";
import type { DashboardAccountOption } from "@/dashboard/protocol";
import { USAGE_RANGES } from "@/dashboard/protocol";
import type { UsageRange } from "@/usage/types";

const RANGE_LABELS: Record<UsageRange, LabelKey> = {
  "7d": "range7d",
  "30d": "range30d",
  "90d": "range90d",
  all: "rangeAll",
};

export const Header = ({
  range,
  onRangeChange,
  onRefresh,
  busy,
  accountOptions,
  accountFilter,
  onAccountFilterChange,
}: {
  range: UsageRange;
  onRangeChange: (range: UsageRange) => void;
  onRefresh: () => void;
  busy: boolean;
  /** The choices of the account filter. It is left out until the logs are read. */
  accountOptions: DashboardAccountOption[] | undefined;
  accountFilter: string;
  onAccountFilterChange: (filter: string) => void;
}) => {
  const { t } = useI18n();
  return (
    <header className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-lg font-semibold tracking-tight">{t("title")}</h1>
      <div className="flex flex-wrap items-center gap-2">
        {accountOptions && accountOptions.length > 1 && (
          <Select
            name="account"
            value={accountFilter}
            items={accountOptions}
            onValueChange={(value) => {
              if (value !== null) onAccountFilterChange(value);
            }}
          >
            <SelectTrigger
              aria-label={t("accountFilter")}
              className="max-w-full sm:max-w-64"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {accountOptions.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <ToggleGroup
          value={[range]}
          onValueChange={(value) => {
            // A group lets the user unpress the only item. Ignore that.
            const next = value[0] as UsageRange | undefined;
            if (next) onRangeChange(next);
          }}
        >
          {USAGE_RANGES.map((value) => (
            <ToggleGroupItem key={value} value={value}>
              {t(RANGE_LABELS[value])}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <Button
          variant="outline"
          size="icon"
          onClick={onRefresh}
          disabled={busy}
          aria-label={t("refresh")}
          title={t("refresh")}
        >
          <RefreshCw className={cn(busy && "animate-spin")} />
        </Button>
      </div>
    </header>
  );
};
