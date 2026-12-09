import { createContext, use } from "react";

import type { LabelKey } from "@/dashboard/labelKeys";

export type Translate = (key: LabelKey, ...args: (string | number)[]) => string;

/** What the components need to write text: labels, and the locale for dates. */
export type I18n = { t: Translate; locale: string };

const fallback: I18n = { t: (key) => key, locale: "en-US" };

export const I18nContext = createContext<I18n>(fallback);

export const useI18n = (): I18n => use(I18nContext);

/** Builds `t` from the labels the extension sent. `{0}` marks a value. */
export const createTranslate =
  (labels: Partial<Record<LabelKey, string>>): Translate =>
  (key, ...args) =>
    (labels[key] ?? key).replace(/\{(\d+)\}/g, (match, index: string) =>
      String(args[Number(index)] ?? match),
    );
