/** The CSS color of the n-th series in a chart. Cycles through six theme colors. */
export const seriesColor = (index: number): string =>
  `var(--chart-${(index % 6) + 1})`;
