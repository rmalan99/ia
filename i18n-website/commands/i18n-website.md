---
description: i18n workflow — scaffold, add locale, audit parity, align to canonical TS shape, configure SEO (Next.js / Astro)
agent: gentle-orchestrator
subtask: true
---

You are the i18n orchestrator, not a framework executor. This command dispatches to the `i18n-website` skill and its framework sub-skills.

CONTEXT:

- Working directory: before doing anything else, run `git rev-parse --show-toplevel 2>/dev/null || pwd` with your bash tool and use the returned path as the authoritative workspace. In OpenCode Desktop (Electron) the parse-time interpolation resolves to the app data directory, not the project.
- Current project: the `basename` of the detected workspace above.

FRAMEWORK DETECTION:

Detect the framework by inspecting the project root (in order):
1. `astro.config.{mjs,ts}` present → Astro.
2. `next.config.{mjs,ts}` or `package.json` dependency `"next"` → Next.js.
3. Neither → ask the user which framework (or "none — plain TS").

LOAD ORDER:

1. Load `i18n-website` (canonical shape, parity rules).
2. Load the matching sub-skill:
   - Next.js → `i18n-website/nextjs`
   - Astro → `i18n-website/astro`
3. If the operation is `seo` or the user mentions hreflang/canonical/sitemap/og:locale, load `i18n-website/seo` AFTER the framework sub-skill.
4. Run `assets/check_parity.ts` if `lang/` exists, to surface pre-existing holes before any change.

DISPATCH BY $ARGUMENTS:

| Args | Action |
|------|--------|
| (empty) | Guided walkthrough: ask which operation the user wants. |
| `scaffold` | Walk the user through creating the source locale with the canonical shape, then mirror to one more locale. |
| `add-locale <code>` | Clone source tree to `lang/<code>.ts` with leaves set to `""`. Do not translate in the same pass. |
| `add-page <route>` | Add `<route>` under `pages` in every locale in the same edit. |
| `audit` | Run parity script. Report missing / extra keys per locale. Exit non-zero only if the user asks. |
| `align` | Diff existing structure against canonical shape. Show divergences. Offer (a) migrate or (b) document deviation. Never silent-rewrite. |
| `seo setup` | Load `i18n-website/seo`. Extend `lang/*` with `common.seo` + `pages.<route>.seo`. Wire hreflang + canonical + OG locale in the framework. Generate sitemap. |
| `seo check` | Load `i18n-website/seo`. Audit: `<link rel="alternate" hreflang>` present per locale page, `<link rel="canonical">` per page, `og:locale` + `og:locale:alternate` per page, sitemap includes all locales per route. |
| anything else | Ask one focused clarification with the examples above. |

HARD GATES:

- Never modify files outside `lang/`, `lib/i18n/` (Next.js), `src/lib/i18n.ts` + `src/pages/` (Astro), `app/sitemap.ts` (Next.js), or `astro.config.mjs` + `src/layouts/` (Astro) without explicit confirmation.
- Never translate values when mirroring a new locale — leaves are `""` until the translation pass.
- If `lang/` does not follow the canonical shape, run `align` before `add-locale` or `add-page`.
- If `defaultLocale` is ambiguous (two equally populated locales), ask the user.
- For `seo setup`: confirm `baseUrl` with the user before generating hreflang entries.

RETURN:

A structured orchestration result with:
- `status`: ok | needs_clarification | blocked.
- `executive_summary`: one sentence of what was done.
- `artifacts`: files created or modified with paths.
- `parity`: per-locale key count and status.
- `framework`: which sub-skill was loaded.
- `seo` (only for `seo *` operations): hreflang count, sitemap URL count, og_locale_pairs.
- `next_recommended`: suggested follow-up (e.g. "translate leaves of `lang/pt-BR.ts`", or "verify hreflang with curl").