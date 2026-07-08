---
name: i18n-website-seo
description: "Trigger: i18n SEO, hreflang, sitemap multi-language, canonical URL, og:locale. Load after i18n-website AND the framework sub-skill to wire SEO metadata across locales."
license: Apache-2.0
metadata:
  author: gentleman-programming
  version: "1.0"
---

## Activation Contract

Load ONLY after `i18n-website` has loaded AND the matching framework sub-skill (`nextjs/SKILL.md` or `astro/SKILL.md`) has wired the dictionary. Activate when the user asks to:

- Add `hreflang` and canonical URLs to a multi-locale site.
- Generate a sitemap with locale alternates.
- Configure Open Graph `og:locale` and `og:locale:alternate`.
- Localize JSON-LD or other structured data per locale.

Do **NOT** load for non-translation SEO (page-speed, schema markup unrelated to i18n), or before the framework sub-skill — this skill extends existing wiring, it does not create it.

## Hard Rules

1. **`common.seo` is mandatory** when this skill loads. Add it to every locale file. Fields: `siteName`, `defaultOgImage`, `twitterHandle`, `formatTitle` (function-as-string template, e.g. `"{page} · {site}"`).
2. **`pages.<route>.seo` is optional** per page. Fields: `title`, `description`, `ogImage`, `noindex`. When absent, fall back to `common.seo` defaults.
3. **hreflang must include self-reference** — every locale page emits `hreflang="<itself>"` plus an entry for every other locale, plus `hreflang="x-default"` pointing to `defaultLocale`.
4. **BCP 47 format**: `hreflang` uses hyphens → underscores (`pt-BR` → `pt_BR`, `en-US` → `en_US`).
5. **Canonical per locale**: every page has ONE canonical URL that matches its locale prefix. Never canonicalize across locales.
6. **og:locale + og:locale:alternate**: the active locale is `og:locale`, every other locale is `og:locale:alternate`. Both arrays required.
7. **Sitemap contains all locales** for every route. Use `alternates.languages` (Next.js) or the equivalent Astro sitemap config so search engines see the full locale graph per URL.
8. **Empty leaves, not absent keys** for new SEO strings — same rule as the main skill.
9. **No HTML in `formatTitle`** — the runtime interpolates. Use placeholders (`{page}`, `{site}`, `{section}`).

## Decision Gates

| Question | Action |
|----------|--------|
| URL strategy? | Path-based (`/es/...`) → prefix per locale. Subdomain → swap baseUrl. Cookie-based → use `defaultLocale` for all entries. Ask. |
| Sitemap type? | Next.js: `app/sitemap.ts` returning `MetadataRoute.Sitemap`. Astro: `@astrojs/sitemap` integration with `i18n` option. |
| JSON-LD needed? | Add per-page structured data via `pages.<route>.seo.jsonLd` (object, not string). Runtime serializes. |
| `noindex` on a page? | Set `pages.<route>.seo.noindex = true`. Skips it from sitemap AND emits `<meta name="robots" content="noindex">`. |
| Existing SEO config? | Diff against `assets/sitemap-config.ts` before overwriting. Never silently rewrite. |

## Execution Steps

1. **Extend canonical shape**: copy `assets/canonical-shape.ts` from the main skill and add `common.seo` + `pages.<route>.seo` (optional). Mirror to every existing locale — leaves empty (`""`) until translation.
2. **Wire `buildAlternates`**: copy `assets/alternates.ts` to `lib/i18n/alternates.ts` (Next.js) or `src/lib/i18n/alternates.ts` (Astro). It produces the hreflang map from `locales`, `defaultLocale`, and `baseUrl`.
3. **Next.js — `generateMetadata`**: extend the existing function in `app/[lang]/layout.tsx` to return `alternates: { canonical: ..., languages: buildAlternates(...) }`, `openGraph: { locale, alternateLocale, images, ... }`, `twitter: { ... }`. Per-page metadata reads from `pages.<route>.seo` with fallback to `common.seo`.
4. **Next.js — sitemap**: create `app/sitemap.ts` exporting a `sitemap()` function. Use the routes list from `pages.<route>` keys in the source dict. Use `assets/sitemap-config.ts` as starting point.
5. **Astro — `<BaseHead>`**: extend `<BaseHead>` in `src/layouts/` to emit hreflang `<link>` tags from `buildAlternates`, plus OG locale tags from `common.seo`. Per-page `<head>` overrides via frontmatter or prop.
6. **Astro — sitemap**: in `astro.config.mjs`, add `integrations: [sitemap({ i18n: { defaultLocale, locales: Object.fromEntries(locales.map(l => [l, \`/\${l}/\`])) } })]`.
7. **Validate**: `curl -I http://localhost:<port>/<locale>/<route>` must return `<link rel="alternate" hreflang="...">` in HTML. Sitemap must list all locales per route.
8. **Audit**: load `/i18n-website seo check` from the orchestrator command to confirm parity.

## Output Contract

Return:
- Files created or modified under `lang/`, `lib/i18n/`, `app/[lang]/`, `app/sitemap.ts`, `astro.config.mjs`, `src/layouts/`.
- `common.seo` keys populated per locale.
- `pages.<route>.seo` populated per page where defined.
- hreflang count: `locales.length` per route + 1 `x-default`.
- Sitemap URL count: `locales.length × routes.length`.
- `og:locale` + `og:locale:alternate` pair count: `locales.length - 1`.
- Validation result (curl headers).

## References

- `assets/alternates.ts` — `buildAlternates(baseUrl, path, locales, defaultLocale)` → hreflang map.
- `assets/sitemap-config.ts` — starter config for Next.js `app/sitemap.ts` and Astro `@astrojs/sitemap`.
- Parent skill: `../SKILL.md` — canonical shape and parity rules.
- Framework sub-skills: `../nextjs/SKILL.md`, `../astro/SKILL.md` — must be loaded first.