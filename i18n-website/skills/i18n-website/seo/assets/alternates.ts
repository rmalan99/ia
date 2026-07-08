export type Locale = string;

export type AlternateEntry = {
  hreflang: string;
  href: string;
};

function stripSlashes(s: string): string {
  return s.replace(/^\/+|\/+$/g, "");
}

function toBcp47(locale: string): string {
  return locale.replace(/-/g, "_");
}

export type BuildAlternatesOptions = {
  baseUrl: string;
  path: string;
  locales: readonly Locale[];
  defaultLocale: Locale;
  prefixDefaultLocale?: boolean;
};

export function buildAlternates(opts: BuildAlternatesOptions): AlternateEntry[] {
  const { baseUrl, path, locales, defaultLocale, prefixDefaultLocale = false } = opts;
  const base = stripSlashes(baseUrl);
  const route = stripSlashes(path);

  const entries: AlternateEntry[] = locales.map((locale) => {
    const isDefault = locale === defaultLocale;
    const localePrefix = isDefault && !prefixDefaultLocale ? "" : `/${locale}`;
    const href = `${base}${localePrefix}${route ? `/${route}` : ""}`;
    return { hreflang: toBcp47(locale), href };
  });

  const defaultHref = entries.find((e) => e.hreflang === toBcp47(defaultLocale))?.href ?? entries[0]?.href ?? "";
  entries.push({ hreflang: "x-default", href: defaultHref });

  return entries;
}

export function buildCanonical(
  baseUrl: string,
  locale: Locale,
  path: string,
  defaultLocale: Locale,
  prefixDefaultLocale = false,
): string {
  const base = stripSlashes(baseUrl);
  const route = stripSlashes(path);
  const isDefault = locale === defaultLocale;
  const localePrefix = isDefault && !prefixDefaultLocale ? "" : `/${locale}`;
  return `${base}${localePrefix}${route ? `/${route}` : ""}`;
}

export function buildOgLocaleAlternates(
  locales: readonly Locale[],
  activeLocale: Locale,
): { locale: string; alternateLocale: string[] } {
  return {
    locale: toBcp47(activeLocale),
    alternateLocale: locales
      .filter((l) => l !== activeLocale)
      .map((l) => toBcp47(l)),
  };
}