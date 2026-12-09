import { seriesColor } from "@webview/lib/colors";

/** A small square in the color of the n-th series, for a legend. */
export const Swatch = ({ index }: { index: number }) => (
  <span
    aria-hidden={true}
    className="size-2 shrink-0 rounded-sm"
    style={{ background: seriesColor(index) }}
  />
);
