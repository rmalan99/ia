---
name: i18n-website-astro
description: "Trigger: i18n Astro, Astro multi-language, [locale] Astro routes, astro-i18next. Load after i18n-website to wire the canonical TS dict into Astro routes."
license: Apache-2.0
metadata:
  author: gentleman-programming
  version: "1.0"
---

## Activation Contract

Load ONLY after `i18n-website` has loaded and confirmed the canonical shape exists in `lang/<locale>.ts`. Activate when the user asks to:

- Wire `lang/*.ts` dictionaries into an Astro site.
- Configure `astro.config.mjs` with `i18n: { defaultLocale, locales }`.
- Add `[locale]/index.astro` dynamic routes or flat `/es/...` / `/en/...` routes.
- Build server-side `t(locale, key)` helpers using `Astro.locals` or props.

Do **NOT** load for non-Astro frameworks.

## Hard Rules

1. **Astro config first**: `i18n.defaultLocale` and `i18n.locales` must list every locale in `lang/`. Missing locale = 404.
2. **Routing strategy**: ask the user. Two options:
   - **Dynamic**: `src/pages/[locale]/index.astro` + `getStaticPaths`.
   - **Flat**: `src/pages/es/index.astro`, `src/pages/en/index.astro`. Less magic, more files.
3. **No React Context**: Astro is server-first. Pass `dict` as a prop or via `Astro.locals.dict`. Do not ship the full dict to client islands unless required.
4. **Type derivation**: `type Dictionary = typeof <sourceLocale>`. Helper signature `t(locale: Locale, key: Path<Dictionary>): string`.
5. **Single import**: `lang/<locale>.ts` is imported directly. No JSON loader needed (Astro handles `.ts` natively).
6. **Strict mode**: Astro 5+ defaults `i18n.routing: "prefix-other-locales"`. Confirm with the user before flipping `prefixDefaultLocale`.
7. **No `as const` removal**: keep `as const` on the source. It is required for the type derivation chain.

## Decision Gates

| Question | Action |
|----------|--------|
| Routing style? | Dynamic `[locale]/` (recommended) vs flat per-locale folders. Ask. |
| `defaultLocale`? | User picks. Most sites use English (`en`) or the source locale. |
| Client islands need translations? | If yes, pass `dict` as prop to the island. If no, render server-side only. |
| SSR or SSG? | `output: "static"` + `getStaticPaths` for each locale. `output: "server"` allows middleware-based locale detection. |
| Existing `astro.config.mjs`? | Diff against `assets/i18n.config.ts` before merging. |

## Execution Steps

1. **Confirm canonical shape**: verify `lang/<locale>.ts` follows `i18n-website` rules.
2. **Update `astro.config.mjs`**: add `i18n: { defaultLocale: "es", locales: ["es", "en"] }`. Confirm routing strategy.
3. **Create routes**: either `[locale]/index.astro` with `getStaticPaths` returning `locales.map((locale) => ({ params: { locale } }))`, or per-locale flat files.
4. **Wire helper**: copy `assets/i18n.config.ts` to `src/lib/i18n.ts`. Export `getDictionary(locale)` and `t(locale, key)`.
5. **Use in pages**: `const { lang } = Astro.params; const dict = getDictionary(lang as Locale);`. Pass `dict` as prop to components.
6. **Type-check**: `astro check` must pass. `Dictionary` must round-trip from the source `.ts`.
7. **SEO optional**: when the user asks for hreflang/canonical/sitemap, load `../seo/SKILL.md` AFTER this one. It extends `<BaseHead>` and configures `@astrojs/sitemap`.

## Output Contract

Return:
- Files created or modified under `src/pages/[locale]/` (or `src/pages/<locale>/`) and `src/lib/i18n.ts`.
- `astro.config.mjs` diff summary.
- Routing strategy chosen.
- `astro check` result.

## References

- `assets/i18n.config.ts` — type-safe dictionary loader and `t()` helper.
- Parent skill: `../SKILL.md` — canonical shape, parity rules.
- Astro i18n docs: `https://docs.astro.build/en/guides/internationalization/` (reference only — read project's Astro version before relying on it).