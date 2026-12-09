import type { CswapErrorKind } from "@/cswap/types";

/** An error from running cswap. `kind` says what went wrong. */
export class CswapError extends Error {
  readonly kind: CswapErrorKind;

  constructor(kind: CswapErrorKind, message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "CswapError";
    this.kind = kind;
  }
}
