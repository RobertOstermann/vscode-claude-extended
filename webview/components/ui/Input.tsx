import { Input as BaseInput } from "@base-ui/react/input";
import { cn } from "@webview/lib/cn";
import type { ComponentProps } from "react";

export const Input = ({
  className,
  ...props
}: ComponentProps<typeof BaseInput>) => (
  <BaseInput
    className={cn(
      "h-8 w-full rounded-md border bg-transparent px-2.5 text-xs outline-none placeholder:text-muted-foreground focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-50",
      className,
    )}
    {...props}
  />
);
