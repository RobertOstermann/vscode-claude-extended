import { Card, CardContent } from "@webview/components/ui/Card";
import { formatCompact, formatCost, formatInteger } from "@webview/lib/format";
import { useI18n } from "@webview/lib/I18n";
import { Activity, Coins, Layers, MessagesSquare } from "lucide-react";
import type { ReactNode } from "react";

import { totalTokens } from "@/usage/aggregate";
import type { UsageSummary } from "@/usage/types";

const Stat = ({
  icon,
  label,
  value,
  hint,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  hint?: string | undefined;
}) => (
  <Card>
    <CardContent className="space-y-1.5">
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground [&_svg]:size-3.5">
        {icon}
        {label}
      </div>
      <p className="text-2xl font-semibold tracking-tight tabular-nums">
        {value}
      </p>
      <p className="min-h-4 text-[11px] text-muted-foreground">{hint}</p>
    </CardContent>
  </Card>
);

export const StatCards = ({ summary }: { summary: UsageSummary }) => {
  const { t, locale } = useI18n();
  const { totals } = summary;
  // The average counts the days that had any usage
  const activeDays = summary.days.filter((day) => day.requests > 0).length;
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,9rem),1fr))] gap-3">
      <Stat
        icon={<Coins />}
        label={t("estimatedCost")}
        value={formatCost(totals.costUsd, locale)}
        hint={
          activeDays > 0
            ? `${t("averagePerDay")}: ${formatCost(totals.costUsd / activeDays, locale)}`
            : undefined
        }
      />
      <Stat
        icon={<Layers />}
        label={t("tokens")}
        value={formatCompact(totalTokens(totals), locale)}
        hint={`${t("input")} ${formatCompact(totals.input, locale)} · ${t("output")} ${formatCompact(totals.output, locale)}`}
      />
      <Stat
        icon={<Activity />}
        label={t("requests")}
        value={formatInteger(totals.requests, locale)}
      />
      <Stat
        icon={<MessagesSquare />}
        label={t("sessions")}
        value={formatInteger(summary.sessionCount, locale)}
      />
    </div>
  );
};
