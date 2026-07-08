# i18n-website

Multi-language websites: canonical TS dict shape, parity rules, framework loaders (Next.js, Astro) and SEO (hreflang, sitemap).

Triggers: `i18n`, `multi-language`, `translation files`, `lang folder`, `translation parity`.

## Install (project-local, default)

The installer copies the skill into `<project-root>/.opencode/`. Your global OpenCode config at `~/.config/opencode/` is **never touched** unless you pass `--target global-opencode` (CLI) or `--global` (bash fallback).

**Via the marketplace CLI:**

```bash
npx @mouseinyl-/ia install i18n-website           # local install into ./.opencode/
npx @mouseinyl-/ia install i18n-website --target global-opencode  # user-level
```

**Manual fallback (no Node required):**

```bash
git clone https://github.com/rmalan99/ia.git
cd ia/i18n-website
./bin/install.sh                  # local:  ../.opencode/
./bin/install.sh --global         # global: ~/.config/opencode/
./bin/install.sh --uninstall      # remove
```

## Update

```bash
npx @mouseinyl-/ia update i18n-website
# or
git -C /path/to/ia pull && /path/to/ia/i18n-website/bin/install.sh
```

## Uninstall

```bash
npx @mouseinyl-/ia uninstall i18n-website
# or
/path/to/ia/i18n-website/bin/install.sh --uninstall
```

## Usage (inside any OpenCode session, in a project where it's installed)

- `/i18n-website scaffold` — create source locale with the canonical `common` + `pages.<route>` shape.
- `/i18n-website add-locale <code>` — clone source tree to a new locale (leaves start empty).
- `/i18n-website add-page <route>` — add a page key to every locale in the same edit.
- `/i18n-website audit` — parity check across all `lang/*.ts`.
- `/i18n-website align` — diff existing structure against the canonical shape.
- `/i18n-website seo setup` — hreflang + canonical + sitemap + OpenGraph locale.
- `/i18n-website seo check` — audit SEO metadata per locale.

## What gets installed (local target)

The installer writes into the **project root**:

```
<project-root>/
├── .opencode/
│   ├── commands/
│   │   └── i18n-website.md              ← slash command orchestrator
│   └── skills/
│       └── i18n-website/
│           ├── SKILL.md                 ← main skill (canonical shape, parity rules)
│           ├── assets/                  ← templates, parity script, loader snippets
│           ├── nextjs/
│           │   ├── SKILL.md             ← framework sub-skill
│           │   └── assets/
│           ├── astro/
│           │   ├── SKILL.md             ← framework sub-skill
│           │   └── assets/
│           └── seo/
│               ├── SKILL.md             ← SEO sub-skill
│               └── assets/
```

Nothing is ever written to `~/.config/opencode/`. Pass `--global` to the bash installer (or `--target global-opencode` to the CLI) only if you explicitly want a user-level install.

## License

Apache-2.0# ia
