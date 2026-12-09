import Fuse from "fuse.js";

/** What the search looks at: the name counts double, as it is what people type. */
type Searchable = { name: string; detail?: string | undefined };

/**
 * Makes a fuzzy search over rows, so a typo or a part of a word still finds the
 * row. An empty query returns every row, in the original order. A search
 * returns the best match first.
 */
export const createSearch = <T extends Searchable>(rows: readonly T[]) => {
  const fuse = new Fuse(rows, {
    keys: [
      { name: "name", weight: 2 },
      { name: "detail", weight: 1 },
    ],
    threshold: 0.4,
    ignoreLocation: true,
  });
  return (query: string): readonly T[] =>
    query.trim() === ""
      ? rows
      : fuse.search(query.trim()).map((result) => result.item);
};
