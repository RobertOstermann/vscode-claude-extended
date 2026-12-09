/**
 * Parses each file in `test/fixtures` with the real parser and prints what came
 * out, so the schema can be checked by hand against cswap output.
 *
 * Usage: npm run check:fixtures
 */

import { readdirSync, readFileSync } from "fs";
import { fileURLToPath } from "url";

import { CswapError } from "@/cswap/errors";
import { parseList } from "@/cswap/client";

const dir = fileURLToPath(new URL("../test/fixtures/", import.meta.url));

for (const file of readdirSync(dir).filter((name) => name.endsWith(".json"))) {
  try {
    const list = parseList(readFileSync(`${dir}${file}`, "utf8"));
    const summary = list.accounts
      .map(
        (account) =>
          `#${account.number} ${account.usageStatus}` +
          (account.usage?.fiveHour
            ? ` 5h=${account.usage.fiveHour.pct}%`
            : "") +
          (account.lastGoodUsage ? " (last good)" : "") +
          (account.usageError ? ` [${account.usageError}]` : ""),
      )
      .join(", ");
    console.log(`OK    ${file}: ${summary}`);
  } catch (error) {
    const kind = error instanceof CswapError ? error.kind : "unexpected";
    console.log(
      `ERROR ${file}: ${kind}: ${error instanceof Error ? error.message : error}`,
    );
  }
}
