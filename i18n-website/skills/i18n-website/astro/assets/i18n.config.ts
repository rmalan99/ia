import { es } from "../../lang/es";
import { en } from "../../lang/en";
import type { Dictionary, Locale } from "./types";

export const locales = ["es", "en"] as const satisfies readonly Locale[];
export const defaultLocale: Locale = "es";

export type { Dictionary, Locale };

const dictionaries: Record<Locale, Dictionary> = {
  es: es as unknown as Dictionary,
  en: en as unknown as Dictionary,
};

export const hasLocale = (locale: string): locale is Locale =>
  (locales as readonly string[]).includes(locale);

export const getDictionary = (locale: Locale): Dictionary => dictionaries[locale];

type Join<K, P> = K extends string
  ? P extends string
    ? `${K}.${P}`
    : never
  : never;

type Paths<T> = T extends object
  ? { [K in keyof T]: K extends string ? (T[K] extends string ? K : Join<K, Paths<T[K]>>) : never }[keyof T]
  : never;

export type DictionaryPath = Paths<Dictionary>;

export function t(locale: Locale, path: DictionaryPath): string {
  const dict = getDictionary(locale);
  const segments = path.split(".");
  let current: unknown = dict;
  for (const segment of segments) {
    if (current && typeof current === "object" && segment in current) {
      current = (current as Record<string, unknown>)[segment];
    } else {
      return "";
    }
  }
  return typeof current === "string" ? current : "";
}