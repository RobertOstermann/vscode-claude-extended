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
import { useI18n } from "@webview/lib/I18n";
import { cn } from "cn";
import { Coffee, RefreshCw } from "lucide-react";

import type { LabelKey } from "@/dashboard/labelKeys";
import type {
  DashboardAccountOption,
  KeepAwakeState,
} from "@/dashboard/protocol";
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
  keepAwake,
  onKeepAwakeChange,
  accountOptions,
  accountFilter,
  onAccountFilterChange,
}: {
  range: UsageRange;
  onRangeChange: (range: UsageRange) => void;
  onRefresh: () => void;
  busy: boolean;
  /** Left out where the computer cannot be kept awake. */
  keepAwake: KeepAwakeState | undefined;
  onKeepAwakeChange: (enabled: boolean) => void;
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
        {keepAwake && (
          <Button
            variant={keepAwake.awake ? "default" : "outline"}
            // On, but waiting for Claude Code to work: outlined, not filled
            className={cn(
              keepAwake.enabled &&
                !keepAwake.awake &&
                "border-primary bg-primary/15 hover:bg-primary/25",
            )}
            onClick={() => onKeepAwakeChange(!keepAwake.enabled)}
            aria-pressed={keepAwake.enabled}
            title={t(
              keepAwake.awake
                ? "keepAwakeActive"
                : keepAwake.enabled
                  ? "keepAwakeWaiting"
                  : "keepAwakeOff",
            )}
          >
            <Coffee />
            {t("keepAwake")}
          </Button>
        )}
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
