import { Toggle } from "@base-ui/react/toggle";
import { ToggleGroup as BaseToggleGroup } from "@base-ui/react/toggle-group";
import { cn } from "@webview/lib/cn";
import type { ComponentProps } from "react";

export const ToggleGroup = ({
  className,
  ...props
}: ComponentProps<typeof BaseToggleGroup>) => (
  <BaseToggleGroup
    className={cn(
      "inline-flex h-8 items-center rounded-lg bg-muted p-0.5",
      className,
    )}
    {...props}
  />
);

export const ToggleGroupItem = ({
  className,
  ...props
}: ComponentProps<typeof Toggle>) => (
  <Toggle
    className={cn(
      "inline-flex h-7 items-center justify-center rounded-md px-2.5 text-xs font-medium whitespace-nowrap text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-1 focus-visible:ring-ring data-[pressed]:bg-background data-[pressed]:text-foreground data-[pressed]:shadow-sm",
      className,
    )}
    {...props}
  />
);
