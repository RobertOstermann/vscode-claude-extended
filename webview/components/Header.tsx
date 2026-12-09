import { Button } from "@webview/components/ui/Button";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@webview/components/ui/ToggleGroup";
import { cn } from "@webview/lib/cn";
import { useI18n } from "@webview/lib/I18n";
import { RefreshCw } from "lucide-react";

import type { UsageRange } from "@/usage/types";

const RANGES = [
  { value: "7d", label: "range7d" },
  { value: "30d", label: "range30d" },
  { value: "90d", label: "range90d" },
  { value: "all", label: "rangeAll" },
] as const;

export const Header = ({
  range,
  onRangeChange,
  onRefresh,
  busy,
}: {
  range: UsageRange;
  onRangeChange: (range: UsageRange) => void;
  onRefresh: () => void;
  busy: boolean;
}) => {
  const { t } = useI18n();
  return (
    <header className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-lg font-semibold tracking-tight">{t("title")}</h1>
      <div className="flex items-center gap-2">
        <ToggleGroup
          value={[range]}
          onValueChange={(value) => {
            // A group lets the user unpress the only item. Ignore that.
            const next = value[0] as UsageRange | undefined;
            if (next) onRangeChange(next);
          }}
        >
          {RANGES.map(({ value, label }) => (
            <ToggleGroupItem key={value} value={value}>
              {t(label)}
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
