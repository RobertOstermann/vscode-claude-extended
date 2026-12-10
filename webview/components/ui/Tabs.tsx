import { Tabs as BaseTabs } from "@base-ui/react/tabs";
import { cn } from "@webview/lib/cn";
import type { ComponentProps } from "react";

export const Tabs = BaseTabs.Root;

export const TabsList = ({
  className,
  ...props
}: ComponentProps<typeof BaseTabs.List>) => (
  <BaseTabs.List
    className={cn(
      "relative inline-flex max-w-full flex-wrap items-center gap-y-0.5 rounded-lg bg-muted p-0.5",
      className,
    )}
    {...props}
  />
);

export const TabsTab = ({
  className,
  ...props
}: ComponentProps<typeof BaseTabs.Tab>) => (
  <BaseTabs.Tab
    className={cn(
      "relative z-10 inline-flex h-7 items-center justify-center rounded-md px-3 text-xs font-medium whitespace-nowrap text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-1 focus-visible:ring-ring data-[active]:text-foreground",
      className,
    )}
    {...props}
  />
);

/** The sliding highlight behind the active tab. */
export const TabsIndicator = () => (
  <BaseTabs.Indicator className="absolute top-0 left-0 z-0 h-(--active-tab-height) w-(--active-tab-width) translate-x-(--active-tab-left) translate-y-(--active-tab-top) rounded-md bg-background shadow-sm transition-all duration-200" />
);

export const TabsPanel = ({
  className,
  ...props
}: ComponentProps<typeof BaseTabs.Panel>) => (
  <BaseTabs.Panel className={cn("mt-4 outline-none", className)} {...props} />
);
