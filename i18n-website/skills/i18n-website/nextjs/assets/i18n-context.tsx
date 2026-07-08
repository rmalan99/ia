"use client";

import { createContext, type ReactNode } from "react";
import type { Dictionary, Locale } from "./types";

export type I18nValue = {
  lang: Locale;
  dict: Dictionary;
};

export const I18nContext = createContext<I18nValue | null>(null);

type ProviderProps = {
  lang: Locale;
  dict: Dictionary;
  children: ReactNode;
};

export function I18nProvider({ lang, dict, children }: ProviderProps) {
  return (
    <I18nContext.Provider value={{ lang, dict }}>{children}</I18nContext.Provider>
  );
}