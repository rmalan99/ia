import type { MetadataRoute } from "next";
import { buildAlternates } from "@/lib/i18n/alternates";
import { locales, defaultLocale } from "@/lib/i18n/get-dictionary";

const baseUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

const routes: readonly string[] = [
  "/",
  "/about",
  "/contact",
];

export default function sitemap(): MetadataRoute.Sitemap {
  return routes.flatMap((route) =>
    buildAlternates({
      baseUrl,
      path: route,
      locales,
      defaultLocale,
    }).map((entry) => ({
      url: entry.href,
      lastModified: new Date(),
      changeFrequency: "monthly" as const,
      priority: route === "/" ? 1 : 0.8,
      alternates: {
        languages: Object.fromEntries(
          buildAlternates({ baseUrl, path: route, locales, defaultLocale }).map(
            (a) => [a.hreflang, a.href],
          ),
        ),
      },
    })),
  );
}