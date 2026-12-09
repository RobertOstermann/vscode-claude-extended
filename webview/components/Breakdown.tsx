import { RankTable } from "@webview/components/RankTable";
import { seriesColor } from "@webview/lib/colors";
import { formatCompact, formatCost, formatInteger } from "@webview/lib/format";
import { useI18n } from "@webview/lib/I18n";

import { totalTokens } from "@/usage/aggregate";
import { formatModelName } from "@/usage/pricing";
import type { UsageSummary, UsageTotals } from "@/usage/types";

/** The cost of a group, or a dash when none of it has a known price. */
const CostCell = ({ totals }: { totals: UsageTotals }) => {
  const { t, locale } = useI18n();
  if (totals.costUsd === 0 && totals.unpricedRequests > 0) {
    return <span title={t("noPrice")}>—</span>;
  }
  return <>{formatCost(totals.costUsd, locale)}</>;
};

/** Horizontal bars: the share of each model in the cost. */
export const ModelShare = ({ summary }: { summary: UsageSummary }) => {
  const { locale } = useI18n();
  const total = summary.totals.costUsd;
  return (
    <ul className="space-y-3">
      {summary.models.map((model, index) => (
        <li key={model.model} className="space-y-1">
          <div className="flex items-baseline justify-between gap-2 text-xs">
            <span className="flex items-center gap-1.5 font-medium">
              <span
                aria-hidden={true}
                className="size-2 rounded-sm"
                style={{ background: seriesColor(index) }}
              />
              {formatModelName(model.model)}
            </span>
            <span className="text-muted-foreground tabular-nums">
              <CostCell totals={model} />
            </span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full"
              style={{
                width: `${total > 0 ? (model.costUsd / total) * 100 : 0}%`,
                background: seriesColor(index),
              }}
            />
          </div>
          <p className="text-[11px] text-muted-foreground tabular-nums">
            {formatInteger(model.requests, locale)} ·{" "}
            {formatCompact(totalTokens(model), locale)}
          </p>
        </li>
      ))}
    </ul>
  );
};

const TOKEN_PARTS = [
  { label: "input", pick: (t: UsageTotals) => t.input },
  { label: "output", pick: (t: UsageTotals) => t.output },
  { label: "cacheRead", pick: (t: UsageTotals) => t.cacheRead },
  {
    label: "cacheWrite",
    pick: (t: UsageTotals) => t.cacheWrite5m + t.cacheWrite1h,
  },
] as const;

/** One bar split into input, output, and cache tokens, with a legend. */
export const TokenBreakdown = ({ totals }: { totals: UsageTotals }) => {
  const { t, locale } = useI18n();
  const all = totalTokens(totals);
  return (
    <div className="space-y-3">
      <div className="flex h-2.5 overflow-hidden rounded-full bg-muted">
        {TOKEN_PARTS.map((part, index) => (
          <div
            key={part.label}
            style={{
              width: `${all > 0 ? (part.pick(totals) / all) * 100 : 0}%`,
              background: seriesColor(index),
            }}
          />
        ))}
      </div>
      <ul className="space-y-1.5 text-xs">
        {TOKEN_PARTS.map((part, index) => (
          <li key={part.label} className="flex items-center gap-1.5">
            <span
              aria-hidden={true}
              className="size-2 rounded-sm"
              style={{ background: seriesColor(index) }}
            />
            {t(part.label)}
            <span className="ml-auto text-muted-foreground tabular-nums">
              {formatCompact(part.pick(totals), locale)}
              {all > 0 && ` · ${Math.round((part.pick(totals) / all) * 100)}%`}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
};

export const ModelsTable = ({ summary }: { summary: UsageSummary }) => {
  const { t } = useI18n();
  return (
    <RankTable
      nameLabel={t("model")}
      searchLabel={t("searchModels")}
      pagination={false}
      rows={summary.models.map((model) => ({
        key: model.model,
        name: formatModelName(model.model),
        detail: model.model,
        totals: model,
      }))}
    />
  );
};

export const ProjectsTable = ({ summary }: { summary: UsageSummary }) => {
  const { t } = useI18n();
  return (
    <RankTable
      nameLabel={t("project")}
      searchLabel={t("searchProjects")}
      rows={summary.projects.map((project) => ({
        key: project.project,
        name: project.project,
        totals: project,
      }))}
    />
  );
};

export const SessionsTable = ({ summary }: { summary: UsageSummary }) => {
  const { t } = useI18n();
  return (
    <RankTable
      nameLabel={t("session")}
      searchLabel={t("searchSessions")}
      title={t("topSessions")}
      rows={summary.sessions.map((session) => ({
        key: session.sessionId,
        name: session.project,
        detail: session.models.map(formatModelName).join(", "),
        totals: session,
        lastMs: session.lastMs,
      }))}
    />
  );
};
