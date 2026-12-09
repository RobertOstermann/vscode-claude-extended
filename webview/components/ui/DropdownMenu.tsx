import { Menu } from "@base-ui/react/menu";
import { cn } from "@webview/lib/cn";

export const DropdownMenu = Menu.Root;
export const DropdownMenuTrigger = Menu.Trigger;

export const DropdownMenuContent = ({
  align = "start",
  side = "bottom",
  sideOffset = 4,
  className,
  ...props
}: Menu.Popup.Props &
  Pick<Menu.Positioner.Props, "align" | "side" | "sideOffset">) => (
  <Menu.Portal>
    <Menu.Positioner
      className="isolate z-50 outline-none"
      align={align}
      side={side}
      sideOffset={sideOffset}
    >
      <Menu.Popup
        className={cn(
          "z-50 min-w-36 origin-(--transform-origin) overflow-hidden rounded-md border bg-popover p-1 text-xs text-popover-foreground shadow-md outline-none",
          className,
        )}
        {...props}
      />
    </Menu.Positioner>
  </Menu.Portal>
);

export const DropdownMenuItem = ({ className, ...props }: Menu.Item.Props) => (
  <Menu.Item
    className={cn(
      "relative flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 outline-hidden select-none data-highlighted:bg-accent data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-3.5 [&_svg]:shrink-0 [&_svg]:text-muted-foreground",
      className,
    )}
    {...props}
  />
);
