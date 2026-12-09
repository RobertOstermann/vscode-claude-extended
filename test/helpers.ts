import { readFileSync } from "fs";
import { fileURLToPath } from "url";

import { parseList } from "@/cswap/client";
import type { CswapList } from "@/cswap/types";

const fixtureUrl = (name: string): URL =>
  new URL(`./fixtures/${name}`, import.meta.url);

/** The text of a file in `test/fixtures`. */
export const readFixture = (name: string): string =>
  readFileSync(fileURLToPath(fixtureUrl(name)), "utf8");

/** A file in `test/fixtures`, parsed like cswap's output. */
export const loadList = (name: string): CswapList =>
  parseList(readFixture(name));
