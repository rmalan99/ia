---
name: i18n-website-nextjs
description: "Trigger: i18n Next.js, App Router i18n, [lang] segment, next-intl alternative. Load after i18n-website to wire the canonical TS dict into Next.js App Router or Pages Router."
license: Apache-2.0
metadata:
  author: gentleman-programming
  version: "1.0"
---

## Activation Contract

Load ONLY after `i18n-website` has loaded and confirmed the canonical shape exists in `lang/<locale>.ts`. Activate when the user asks to:

- Wire `lang/*.ts` dictionaries into a Next.js app (App Router or Pages Router).
- Replace or complement `next-intl` / `next-i18next` with a typed TS loader.
- Add `[lang]` dynamic segment, `generateStaticParams`, or locale-aware `generateMetadata`.
- Build a server-only `getDictionary(locale)` plus client `useTranslations()` hook.

Do **NOT** load for non-Next frameworks, or if `lang/<locale>.ts` does not yet follow the canonical shape — send back to `i18n-website` first.

## Hard Rules

1. **Server-only loader**: `getDictionary.ts` must start with `import "server-only";`. Never bundle the full dictionary into the client.
2. **Type derivation**: `type Dictionary = typeof <sourceLocale>` from the source `.ts`. All other locales satisfy `Record<Locale, Dictionary>`.
3. **App Router pattern**: `[lang]/layout.tsx` resolves `lang` from params, calls `hasLocale(lang)`, calls `notFound()` on miss, fetches the dict, wraps children in `<I18nProvider lang={lang} dict={dict}>`.
4. **`generateStaticParams`**: returns `locales.map((lang) => ({ lang }))` for SSG. Required when `output: "export"` or default static rendering.
5. **`generateMetadata`**: pulls `dict.meta.title` and `dict.meta.description` from the resolved locale. Returns `{}` when locale is invalid.
6. **Client provider**: `I18nContext` typed `<I18nValue | null>`, `useI18n()` throws if used outside `<I18nProvider>`.
7. **No `any`, no `as unknown as`**: type the dict directly. If the user's `.ts` has runtime-only fields (e.g. `image: "/portfolio/x.png"`), augment once at the loader boundary.
8. **Middleware optional**: only add `middleware.ts` for cookie/header detection if the user asks. Default to path-segment routing.
9. **Hard-coded `defaultLocale`**: export `defaultLocale` from the loader. Document it in the file header.

## Decision Gates

| Question | Action |
|----------|--------|
| App Router or Pages Router? | App Router: `[lang]/layout.tsx` + server components. Pages Router: `getStaticProps` + `getStaticPaths`. |
| Source locale name? | User picks. Default to `es` if both `es.ts` and `en.ts` exist with equal content. |
| Runtime fallback? | Ask. Most TS loader setups fall back by file swap. next-intl falls back per-key. |
| Existing `lib/i18n/` files? | Diff against `assets/get-dictionary.ts` and `assets/i18n-context.tsx` before overwriting. |
| Project on Next 16? | Read `node_modules/next/dist/docs/` before writing any routing code (project rule). |

## Execution Steps

1. **Confirm canonical shape**: verify `lang/<locale>.ts` follows `i18n-website` rules. If not, redirect to the main skill.
2. **Copy loader assets**: `cp assets/get-dictionary.ts lib/i18n/get-dictionary.ts` and `cp assets/i18n-context.tsx lib/i18n/i18n-context.tsx`. Adjust import paths to match the project (`@/lang/<locale>` vs relative).
3. **Register locales**: `export const locales = ["es", "en"] as const satisfies readonly Locale[]` and `export const defaultLocale: Locale = "es"`.
4. **Wire `[lang]/layout.tsx`**: resolve params, validate with `hasLocale`, fetch dict, wrap in `<I18nProvider>`. Mirror the pattern in `app/[lang]/layout.tsx` for App Router.
5. **`generateStaticParams` + `generateMetadata`**: add both to the layout.
6. **Hook on the client**: import `useI18n` from `@/lib/i18n/use-i18n`. Never expose the full dict to client components that don't need it — read from the hook in components that are already inside `<I18nProvider>`.
7. **Sanity check**: `bunx tsc --noEmit` (or `pnpm tsc --noEmit`) must pass. The `Dictionary` type must round-trip from the source `.ts`.
8. **SEO optional**: when the user asks for hreflang/canonical/sitemap, load `../seo/SKILL.md` AFTER this one. It extends `generateMetadata` and adds `app/sitemap.ts`.

## Output Contract

Return:
- Files created or modified under `lib/i18n/` and `app/[lang]/`.
- Locales registered and which one is `defaultLocale`.
- Whether middleware was added (only on explicit request).
- `tsc --noEmit` result.
- For refactor requests: list of divergences between the old structure and the canonical shape, and whether `align` was run.

## References

- `assets/get-dictionary.ts` — server-only loader with typed `Dictionary`.
- `assets/i18n-context.tsx` — `I18nProvider` client component.
- Parent skill: `../SKILL.md` — canonical shape, parity rules.