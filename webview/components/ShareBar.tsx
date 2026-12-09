import { cn } from "@webview/lib/cn";

/** A thin bar filled to a percent, in a color, such as a share of the cost. */
export const ShareBar = ({
  percent,
  color,
  className,
}: {
  percent: number;
  /** A CSS color, for example from `seriesColor`. */
  color: string;
  /** The height, for example `h-1`. */
  className?: string;
}) => (
  <div
    className={cn(
      "h-1.5 w-full overflow-hidden rounded-full bg-muted",
      className,
    )}
  >
    <div
      className="h-full rounded-full"
      style={{
        width: `${Math.min(100, Math.max(0, percent))}%`,
        background: color,
      }}
    />
  </div>
);
