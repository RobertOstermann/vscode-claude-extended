import { Progress as BaseProgress } from "@base-ui/react/progress";
import { cn } from "@webview/lib/cn";

export type Tone = "success" | "warning" | "destructive" | "muted";

const toneClass: Record<Tone, string> = {
  success: "bg-success",
  warning: "bg-warning",
  destructive: "bg-destructive",
  muted: "bg-muted-foreground",
};

/**
 * A usage bar. `marker` draws a tick where usage would be if it were spread
 * evenly over the window.
 */
export const Progress = ({
  value,
  tone,
  marker,
  label,
  className,
}: {
  value: number;
  tone: Tone;
  marker?: number | undefined;
  label: string;
  className?: string;
}) => (
  <BaseProgress.Root
    value={Math.min(100, Math.max(0, value))}
    aria-label={label}
    className={cn("relative", className)}
  >
    <BaseProgress.Track className="relative block h-2 overflow-hidden rounded-full bg-muted">
      <BaseProgress.Indicator
        className={cn(
          "block h-full rounded-full transition-all duration-500",
          toneClass[tone],
        )}
      />
    </BaseProgress.Track>
    {marker !== undefined && (
      <span
        aria-hidden={true}
        className="absolute -top-0.5 h-3 w-0.5 rounded-full bg-foreground/70"
        style={{ left: `calc(${Math.min(100, Math.max(0, marker))}% - 1px)` }}
      />
    )}
  </BaseProgress.Root>
);
