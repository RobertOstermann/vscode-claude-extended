import { CostCell } from "@webview/components/CostCell";
import { RankTable } from "@webview/components/RankTable";
import { ShareBar } from "@webview/components/ShareBar";
import { Swatch } from "@webview/components/Swatch";
import { seriesColor } from "@webview/lib/colors";
import { formatCompact, formatInteger, share } from "@webview/lib/format";
import { useI18n } from "@webview/lib/I18n";

import { totalTokens } from "@/usage/aggregate";
import { formatModelName } from "@/usage/pricing";
import type { UsageSummary, UsageTotals } from "@/usage/types";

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
              <Swatch index={index} />
              {formatModelName(model.model)}
            </span>
            <span className="text-muted-foreground tabular-nums">
              <CostCell totals={model} />
            </span>
          </div>
          <ShareBar
            percent={share(model.costUsd, total)}
            color={seriesColor(index)}
          />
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
              width: `${share(part.pick(totals), all)}%`,
              background: seriesColor(index),
            }}
          />
        ))}
      </div>
      <ul className="space-y-1.5 text-xs">
        {TOKEN_PARTS.map((part, index) => (
          <li key={part.label} className="flex items-center gap-1.5">
            <Swatch index={index} />
            {t(part.label)}
            <span className="ml-auto text-muted-foreground tabular-nums">
              {formatCompact(part.pick(totals), locale)}
              {all > 0 && ` · ${Math.round(share(part.pick(totals), all))}%`}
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
      tableClassName="min-w-[56rem]"
      rows={summary.sessions.map((session) => ({
        key: session.sessionId,
        name: session.title ?? t("untitledSession"),
        project: session.project,
        detail: session.models.map(formatModelName).join(", "),
        totals: session,
        lastMs: session.lastMs,
      }))}
    />
  );
};
