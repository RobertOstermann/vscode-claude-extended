import { barY, defineChart, stack } from "@tanstack/charts";
import { Chart } from "@tanstack/charts/react";
import { scaleBand } from "@tanstack/charts/scales/band";
import { scaleLinear } from "@tanstack/charts/scales/linear";
import { tooltip } from "@tanstack/charts/tooltip";
import { seriesColor } from "@webview/lib/colors";
import { formatCost, formatDay } from "@webview/lib/format";
import { useI18n } from "@webview/lib/I18n";
import { useMemo } from "react";

import { formatModelName } from "@/usage/pricing";
import type { DayUsage } from "@/usage/types";

/** The cost of one model on one day. */
type CostRow = { date: string; model: string; cost: number };

/** A stacked bar chart of the cost of every day, split by model. */
export const DailyChart = ({
  days,
  models,
}: {
  days: DayUsage[];
  /** Model ids, in the order of their color. */
  models: string[];
}) => {
  const { t, locale } = useI18n();

  const definition = useMemo(() => {
    const rows: CostRow[] = days.flatMap((day) =>
      models.flatMap((model) => {
        const cost = day.byModel[model] ?? 0;
        return cost > 0 ? [{ date: day.date, model, cost }] : [];
      }),
    );
    const whole = (value: number): string =>
      formatCost(value, locale).replace(/\.00$/, "");

    return defineChart({
      marks: [
        barY(rows, {
          x: "date",
          y: "cost",
          color: "model",
          layout: stack({ order: models }),
        }),
      ],
      scales: {
        // Every day is on the axis, also the days without usage
        x: {
          scale: scaleBand<string>()
            .domain(days.map((day) => day.date))
            .padding(0.25),
          axis: {
            ticks: {
              // About eight labels, however many days there are
              values: days
                .filter((_, index) => index % Math.ceil(days.length / 8) === 0)
                .map((day) => day.date),
              format: (value) => formatDay(String(value), locale),
            },
          },
        },
        y: {
          scale: scaleLinear,
          nice: true,
          grid: true,
          axis: { ticks: { format: (value) => whole(Number(value)) } },
        },
      },
      color: { domain: models },
      focus: "group-x",
      tooltip: {
        use: tooltip,
        formatGroup: (points) => {
          const first = points[0];
          if (!first) return "";
          const total = points.reduce(
            (sum, point) => sum + point.datum.cost,
            0,
          );
          return [
            `${formatDay(first.datum.date, locale)} · ${formatCost(total, locale)}`,
            ...points.map(
              (point) =>
                `${formatModelName(point.datum.model)}: ${formatCost(point.datum.cost, locale)}`,
            ),
          ].join("\n");
        },
      },
    });
  }, [days, models, locale]);

  return (
    <div className="space-y-3">
      <Chart
        definition={definition}
        height={240}
        ariaLabel={t("dailyCost")}
        className="text-muted-foreground"
      />

      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
        {models.map((model, index) => (
          <li key={model} className="flex items-center gap-1.5">
            <span
              aria-hidden={true}
              className="size-2 rounded-sm"
              style={{ background: seriesColor(index) }}
            />
            {formatModelName(model)}
          </li>
        ))}
      </ul>
    </div>
  );
};
