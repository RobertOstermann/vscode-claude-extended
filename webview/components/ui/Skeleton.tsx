import { cn } from "@webview/lib/cn";
import type { ComponentProps } from "react";

export const Skeleton = ({ className, ...props }: ComponentProps<"div">) => (
  <div
    aria-hidden={true}
    className={cn("animate-pulse rounded-md bg-muted", className)}
    {...props}
  />
);
