import { createContext, use } from "react";

import type { LabelKey } from "@/dashboard/labelKeys";
import type { DashboardLabels } from "@/dashboard/protocol";

export type Translate = (key: LabelKey, ...args: (string | number)[]) => string;

/** What the components need to write text: labels, and the locale for dates. */
export type I18n = { t: Translate; locale: string };

const fallback: I18n = { t: (key) => key, locale: "en-US" };

export const I18nContext = createContext<I18n>(fallback);

export const useI18n = (): I18n => use(I18nContext);

/**
 * Builds `t` from the labels the extension sent. `{0}` marks a value. A label
 * that is missing all the same (an older extension host) shows its key.
 */
export const createTranslate =
  (labels: DashboardLabels): Translate =>
  (key, ...args) =>
    ((labels[key] as string | undefined) ?? key).replace(
      /\{(\d+)\}/g,
      (match, index: string) => String(args[Number(index)] ?? match),
    );
