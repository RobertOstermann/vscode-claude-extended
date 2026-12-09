import { cn } from "@webview/lib/cn";
import type { VariantProps } from "class-variance-authority";
import { cva } from "class-variance-authority";
import type { ComponentProps } from "react";

const alertVariants = cva(
  "flex items-start gap-2 rounded-lg border px-3 py-2 text-xs [&_svg]:mt-0.5 [&_svg]:size-3.5 [&_svg]:shrink-0",
  {
    variants: {
      tone: {
        info: "border-info/30 bg-info/10",
        warning: "border-warning/30 bg-warning/10",
        error: "border-destructive/30 bg-destructive/10",
      },
    },
    defaultVariants: { tone: "info" },
  },
);

export const Alert = ({
  className,
  tone,
  ...props
}: ComponentProps<"div"> & VariantProps<typeof alertVariants>) => (
  <div
    role="status"
    className={cn(alertVariants({ tone }), className)}
    {...props}
  />
);
