---
name: i18n-website
description: "Trigger: i18n, multi-language, translation files, lang folder, translation parity. Create and maintain TS-based website translation dictionaries organized by domain."
license: Apache-2.0
metadata:
  author: gentleman-programming
  version: "1.0"
---

## Activation Contract

Load when the user asks to:
- Add a new locale (`/i18n-website add-locale pt-BR`).
- Scaffold translation files for a website (`/i18n-website scaffold`).
- Audit or fix key parity across `lang/*.ts` (`/i18n-website audit`).
- Align existing dictionaries to the canonical `common` / `pages.<route>` shape (`/i18n-website align`).

Do **NOT** load for: inline string translation in source, mobile string resources (`.strings` / Android XML), backend catalogs (gettext PO), or translation memory (TMX/XLIFF).

## Hard Rules

1. **Format**: `lang/<locale>.ts` exports `export const <locale> = { ... } as const`. TS-first, not JSON. The `as const` is mandatory for type derivation.
2. **Canonical shape**: every file has `common` + `pages.<route>.<section>.<field>`. `common` is non-optional even on single-page sites.
3. **Parity**: every locale file shares the same key tree as the source-of-truth. Missing keys break runtime fallback — never omit, always add `""`.
4. **Empty leaves, not absent keys**: when scaffolding a new locale, copy the source tree verbatim and replace values with `""`. Runtime falls back to source.
5. **No raw HTML** in leaves. ICU placeholders (`{name}`, `{count, plural, one {# item} other {# items}}`) are allowed.
6. **Type derivation**: source locale defines `type Dictionary = typeof es`. Other locales satisfy `Record<Locale, Dictionary>`. Sub-skill of framework provides the loader.
7. **Section names** come from the user's source content (hero, form, cta, features). Never invent.
8. **Route names** must match the URL: `/pricing` → `pages.pricing`. Loading code uses the path directly.
9. **One file per locale, never split per page** (`lang/es/home.ts`). Splitting breaks parity checks and forces runtime merging.

## Decision Gates

| Operation | Action |
|-----------|--------|
| Add locale | Clone source tree to `lang/<new>.ts`. Replace leaf values with `""`. Do not translate yet. |
| Add page | Add `<route>` under `pages` in every locale in the same edit. Same for shared `common.<section>`. |
| Rename key | Grep all locales. Update every file in the same edit. No redirects. |
| Audit parity | Run `bun run assets/check_parity.ts lang/ <source-locale>`. Exit 0 = OK, 1 = diff per locale. |
| Existing structure diverges | Show divergences. Offer (a) migrate to canonical, (b) document deviation. Never silently rewrite. |
| Framework unknown | Ask. next-intl, react-i18next, vue-i18n, plain TS loader — fallback behavior differs. |

## Execution Steps

1. **Inventory**: read every `lang/*.ts`. Identify source-of-truth (most populated keys). If only one locale exists and the user wants more, ask which is source.
2. **Seed**: if no `lang/` exists, scaffold from `assets/canonical-shape.ts` with real values for `common` and `""` for `pages.*` until content arrives.
3. **Mirror**: for each additional locale, copy the source tree verbatim, replace leaves with `""`. Do not translate in the same pass.
4. **Validate**: run `check_parity.ts`. Fix holes by adding `""`, never by deleting from source.
5. **Confirm fallback**: ask the user which locale the runtime falls back to. `next-intl` falls back per-key, `react-i18next` needs explicit config, plain TS loaders fall back by file swap.
6. **Dispatch**: load the framework sub-skill (`nextjs/SKILL.md` or `astro/SKILL.md`) for loader integration. Do not generate loader code from the main skill.

## Output Contract

Return:
- Files created or modified under `lang/`.
- Per-locale key count and parity status against source.
- Which framework sub-skill was loaded (`i18n-website/nextjs` or `i18n-website/astro`).
- For `audit`: per-locale diff (missing keys, extra keys).
- For `align`: list of divergences and chosen resolution.

## References

- `assets/canonical-shape.ts` — TS template of the canonical shape with `as const` + `Dictionary` type. Includes `common.seo` + `pages.<route>.seo` blocks.
- `assets/check_parity.ts` — parity audit script (run via `bun` or `tsx`).
- `nextjs/SKILL.md` — Next.js App Router / Pages Router loader integration.
- `astro/SKILL.md` — Astro loader integration.
- `seo/SKILL.md` — SEO sub-skill: hreflang, canonical URLs, Open Graph locale, sitemap. Load AFTER the framework sub-skill.