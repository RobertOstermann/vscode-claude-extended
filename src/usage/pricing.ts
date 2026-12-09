import type { TokenCounts } from "@/usage/types";

/**
 * Prices in US dollars per million tokens. The values were checked against the
 * `cost-state` entries Claude Code writes in its own logs: they match to the
 * cent. Cache reads cost 5% of input, 5 minute writes 125%, and 1 hour writes
 * 200%. Output is 5 times input.
 */
type Price = {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite5m: number;
  cacheWrite1h: number;
};

const priceFromInput = (input: number): Price => ({
  input,
  output: input * 5,
  cacheRead: input * 0.05,
  cacheWrite5m: input * 1.25,
  cacheWrite1h: input * 2,
});

/** Price of one web search request, in US dollars. */
export const WEB_SEARCH_PRICE = 0.01;

/** Model families with a known price. The first pattern that matches wins. */
const PRICES: { pattern: RegExp; price: Price }[] = [
  { pattern: /opus-5/, price: priceFromInput(4) },
  { pattern: /sonnet-5/, price: priceFromInput(2) },
  { pattern: /haiku-5/, price: priceFromInput(0.1) },
];

const PER_MILLION = 1_000_000;

/**
 * The estimated cost of a request in US dollars, or undefined for an unknown
 * model.
 */
export const estimateCost = (
  model: string,
  tokens: TokenCounts,
): number | undefined => {
  const entry = PRICES.find(({ pattern }) => pattern.test(model));
  if (!entry) return undefined;
  const { price } = entry;
  return (
    (tokens.input * price.input +
      tokens.output * price.output +
      tokens.cacheRead * price.cacheRead +
      tokens.cacheWrite5m * price.cacheWrite5m +
      tokens.cacheWrite1h * price.cacheWrite1h) /
      PER_MILLION +
    tokens.webSearches * WEB_SEARCH_PRICE
  );
};

/** A readable model name: `claude-opus-5-5` becomes `Opus 5.5`. */
export const formatModelName = (model: string): string => {
  const match =
    /^claude-(opus|sonnet|haiku)-(\d+)(?:-(\d{1,2}))?(?:-\d{8})?/.exec(
      model.replace(/\[.*\]$/, ""),
    );
  if (!match) return model;
  const [, family, major, minor] = match;
  const name = `${family![0]!.toUpperCase()}${family!.slice(1)}`;
  return `${name} ${major}${minor ? `.${minor}` : ""}`;
};
