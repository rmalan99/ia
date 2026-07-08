import "server-only";
import { es } from "../../lang/es";
import { en } from "../../lang/en";
import type { Dictionary, Locale } from "./types";

const enDict: Dictionary = en as unknown as Dictionary;
const esDict: Dictionary = es as unknown as Dictionary;

const dictionaries: Record<Locale, () => Promise<Dictionary>> = {
  es: async () => esDict,
  en: async () => enDict,
};

export const locales = ["es", "en"] as const satisfies readonly Locale[];
export const defaultLocale: Locale = "es";

export const hasLocale = (locale: string): locale is Locale =>
  (locales as readonly string[]).includes(locale);

export const getDictionary = async (locale: Locale): Promise<Dictionary> =>
  dictionaries[locale]();