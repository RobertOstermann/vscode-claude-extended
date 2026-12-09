import { Select as BaseSelect } from "@base-ui/react/select";
import { cn } from "@webview/lib/cn";
import { Check, ChevronDown } from "lucide-react";

export const Select = BaseSelect.Root;
export const SelectValue = BaseSelect.Value;

export const SelectTrigger = ({
  className,
  children,
  ...props
}: BaseSelect.Trigger.Props) => (
  <BaseSelect.Trigger
    className={cn(
      "flex h-8 w-fit items-center justify-between gap-2 rounded-md border bg-transparent px-2.5 text-xs whitespace-nowrap outline-none hover:bg-accent focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50",
      className,
    )}
    {...props}
  >
    {children}
    <BaseSelect.Icon
      render={<ChevronDown className="size-3.5 text-muted-foreground" />}
    />
  </BaseSelect.Trigger>
);

export const SelectContent = ({
  className,
  children,
  ...props
}: BaseSelect.Popup.Props) => (
  <BaseSelect.Portal>
    <BaseSelect.Positioner
      side="bottom"
      sideOffset={4}
      alignItemWithTrigger={false}
      className="isolate z-50"
    >
      <BaseSelect.Popup
        className={cn(
          "relative z-50 max-h-(--available-height) min-w-[max(5rem,var(--anchor-width))] origin-(--transform-origin) overflow-y-auto rounded-md border bg-popover text-xs text-popover-foreground shadow-md",
          className,
        )}
        {...props}
      >
        <BaseSelect.List className="p-1">{children}</BaseSelect.List>
      </BaseSelect.Popup>
    </BaseSelect.Positioner>
  </BaseSelect.Portal>
);

export const SelectItem = ({
  className,
  children,
  ...props
}: BaseSelect.Item.Props) => (
  <BaseSelect.Item
    className={cn(
      "relative flex w-full cursor-pointer items-center gap-2 rounded-sm py-1.5 ps-2 pe-7 outline-hidden select-none data-highlighted:bg-accent",
      className,
    )}
    {...props}
  >
    <BaseSelect.ItemIndicator
      render={
        <span className="absolute inset-e-2 flex size-3.5 items-center justify-center" />
      }
    >
      <Check className="size-3.5" />
    </BaseSelect.ItemIndicator>
    <BaseSelect.ItemText>{children}</BaseSelect.ItemText>
  </BaseSelect.Item>
);
