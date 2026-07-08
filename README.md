# rmalan99/ia — Skill Marketplace

A marketplace of LLM-first skill packs for [OpenCode](https://opencode.ai) and friends.

**Installs are project-local by default.** The CLI copies skills into `<project>/.opencode/` — never touches your global `~/.config/opencode/` unless you explicitly opt in with `--target global-opencode`.

## What's in here

| Skill | Version | Description |
|-------|---------|-------------|
| [`i18n-website`](./i18n-website/) | `1.0.0` | Multi-language websites: canonical TS dict shape + parity rules + Next.js/Astro loaders + SEO (hreflang, sitemap). |

More skills land here as they're authored.

## Install the CLI

You don't need to clone this repo to use the skills. The CLI fetches the manifest from GitHub and downloads only what you select.

```bash
npx @mouseinyl-/ia                          # opens the TUI
npx @mouseinyl-/ia install <name>           # install one skill into the current project
npx @mouseinyl-/ia install <name> --target global-opencode  # …or into ~/.config/opencode/
npx @mouseinyl-/ia list                     # show what's available
npx @mouseinyl-/ia update                   # check for updates
npx @mouseinyl-/ia uninstall <name>         # remove from current project
npx @mouseinyl-/ia doctor                   # show install paths and what's installed
```

Or install the CLI globally for a faster daily driver:

```bash
npm install -g @mouseinyl-/ia
ia
```

## Targets

The CLI installs to one of these targets. Default is **local**.

| Target | Path | Use it when |
|--------|------|-------------|
| `local` *(default)* | `<cwd>/.opencode/` | You want the skill scoped to one project. Never touches `~/`. |
| `global-opencode` | `~/.config/opencode/` | You want the skill available in every OpenCode session on this machine. |
| `claude` *(planned)* | `~/.claude/` | Phase 2. |
| `codex` *(planned)* | `~/.codex/` | Phase 2. |

The bash fallback (`<skill>/bin/install.sh`) defaults to local too. Pass `--global` to flip it.

## For skill authors

Each skill is a self-contained subdirectory:

```
<skill-name>/
├── README.md            # what the skill does + how to use it
├── bin/
│   └── install.sh       # non-TUI fallback installer (optional but recommended)
├── commands/
│   └── <name>.md        # slash command(s) shipped by the skill
└── skills/
    └── <name>/
        ├── SKILL.md     # main skill + sub-skills nested under here
        └── assets/      # templates, schemas, helper scripts
```

Add a new entry to `manifest.json` at the repo root, push to `main`, and the CLI picks it up on the next refresh.

## Manual / fallback install

Each skill ships its own `bin/install.sh`:

```bash
git clone https://github.com/rmalan99/ia.git
cd ia/i18n-website
./bin/install.sh                # local (./.opencode/) — default
./bin/install.sh --global       # user-level (~/.config/opencode/)
./bin/install.sh --uninstall    # remove
```

## License

Apache-2.0