import type { ClassValue } from "clsx";
import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";

/** Joins class names and lets the later Tailwind class win, as shadcn does. */
export const cn = (...inputs: ClassValue[]): string => twMerge(clsx(inputs));
