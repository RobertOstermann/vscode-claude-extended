import { cn } from "@webview/lib/cn";
import type { ComponentProps } from "react";

export const Table = ({ className, ...props }: ComponentProps<"table">) => (
  <div className="relative w-full">
    <table
      className={cn("w-full caption-bottom text-xs", className)}
      {...props}
    />
  </div>
);

export const TableHeader = ({
  className,
  ...props
}: ComponentProps<"thead">) => (
  <thead className={cn("[&_tr]:border-b", className)} {...props} />
);

export const TableBody = ({ className, ...props }: ComponentProps<"tbody">) => (
  <tbody className={cn("[&_tr:last-child]:border-0", className)} {...props} />
);

export const TableRow = ({ className, ...props }: ComponentProps<"tr">) => (
  <tr
    className={cn("border-b transition-colors hover:bg-muted/50", className)}
    {...props}
  />
);

export const TableHead = ({ className, ...props }: ComponentProps<"th">) => (
  <th
    className={cn(
      "h-9 px-3 text-start align-middle font-medium whitespace-nowrap text-foreground",
      className,
    )}
    {...props}
  />
);

export const TableCell = ({ className, ...props }: ComponentProps<"td">) => (
  <td className={cn("px-3 py-2 align-middle", className)} {...props} />
);
