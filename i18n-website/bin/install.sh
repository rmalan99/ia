#!/usr/bin/env bash
# i18n-website fallback installer (no Node required).
# Installs LOCALLY into <project-root>/.opencode/. Never touches ~/.
#
# Usage:
#   ./bin/install.sh                # install to ../.opencode (project-local)
#   ./bin/install.sh --dry-run      # show plan without copying
#   ./bin/install.sh --uninstall    # remove from .opencode
#   ./bin/install.sh --global       # install to ~/.config/opencode/ instead
#   ./bin/install.sh --help

set -euo pipefail

# ---------- Locate source root (this script's parent directory) ----------
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SKILL_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
SKILL_NAME="$(basename "$SKILL_ROOT")"

# Project root is one level up from i18n-website/.
PROJECT_ROOT="$(cd "$SKILL_ROOT/.." && pwd)"

SOURCE_SKILLS_DIR="$SKILL_ROOT/skills/$SKILL_NAME"
SOURCE_COMMANDS_DIR="$SKILL_ROOT/commands"

# ---------- Defaults: LOCAL install (project root, never ~/) ----------
LOCAL_BASE="$PROJECT_ROOT/.opencode"
GLOBAL_BASE="$HOME/.config/opencode"

USE_GLOBAL=0
DRY_RUN=0
UNINSTALL=0
TARGET_BASE="$LOCAL_BASE"

print_help() {
  cat <<EOF
i18n-website fallback installer

Default behavior: installs into <project-root>/.opencode/ (LOCAL).
This script NEVER touches ~/.config/opencode/ unless you pass --global.

Usage:
  $0                                Install locally into ./i18n-website/../.opencode/
  $0 --global                       Install globally into ~/.config/opencode/
  $0 --target <dir>                 Install into a custom directory
  $0 --dry-run                      Show what would happen without copying
  $0 --uninstall                    Remove installed files
  $0 --help

By default this is a per-project install. The skill becomes available to
OpenCode only when invoked from inside this project (or any project that
contains the .opencode/ directory after install).
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --dry-run)   DRY_RUN=1; shift ;;
    --uninstall) UNINSTALL=1; shift ;;
    --global)    USE_GLOBAL=1; TARGET_BASE="$GLOBAL_BASE"; shift ;;
    --target)    TARGET_BASE="$2"; shift 2 ;;
    --help|-h)   print_help; exit 0 ;;
    *) echo "Unknown flag: $1" >&2; print_help >&2; exit 2 ;;
  esac
done

TARGET_SKILLS_DIR="$TARGET_BASE/skills/$SKILL_NAME"
TARGET_COMMANDS_DIR="$TARGET_BASE/commands"
TARGET_COMMAND_FILE="$TARGET_COMMANDS_DIR/$SKILL_NAME.md"

# ---------- Validations ----------
if [[ ! -d "$SOURCE_SKILLS_DIR" ]]; then
  echo "ERROR: source skills dir not found: $SOURCE_SKILLS_DIR" >&2
  echo "Run this script from inside the i18n-website/ directory of the rmalan99/ia repo." >&2
  exit 1
fi

if [[ ! -f "$SOURCE_SKILLS_DIR/SKILL.md" ]]; then
  echo "ERROR: SKILL.md not found at $SOURCE_SKILLS_DIR/SKILL.md" >&2
  exit 1
fi

# Validate frontmatter of every SKILL.md we ship.
validate_frontmatter() {
  local file="$1"
  if ! head -n 1 "$file" | grep -q '^---$'; then
    echo "ERROR: $file has no YAML frontmatter (missing opening ---)" >&2
    return 1
  fi
  if ! awk 'NR>1 && /^---$/{found=1; exit} END{exit !found}' "$file" >/dev/null; then
    echo "ERROR: $file has unclosed YAML frontmatter" >&2
    return 1
  fi
  local desc
  desc=$(awk '/^description:/{sub(/^description:[[:space:]]*/, ""); print; exit}' "$file")
  local desc_len=${#desc}
  if (( desc_len > 250 )); then
    echo "ERROR: $file description is ${desc_len} chars (>250). Trim it." >&2
    return 1
  fi
}

# ---------- Uninstall ----------
if [[ $UNINSTALL -eq 1 ]]; then
  if [[ "$TARGET_BASE" == "$LOCAL_BASE" ]]; then
    echo "Uninstalling $SKILL_NAME from LOCAL target ($TARGET_BASE)"
  else
    echo "Uninstalling $SKILL_NAME from $TARGET_BASE"
  fi
  if [[ -d "$TARGET_SKILLS_DIR" ]]; then
    if [[ $DRY_RUN -eq 1 ]]; then echo "  - would remove $TARGET_SKILLS_DIR"
    else rm -rf "$TARGET_SKILLS_DIR"; echo "  - removed $TARGET_SKILLS_DIR"; fi
  fi
  if [[ -f "$TARGET_COMMAND_FILE" ]]; then
    if [[ $DRY_RUN -eq 1 ]]; then echo "  - would remove $TARGET_COMMAND_FILE"
    else rm -f "$TARGET_COMMAND_FILE"; echo "  - removed $TARGET_COMMAND_FILE"; fi
  fi
  echo "Done."
  exit 0
fi

# ---------- Install ----------
if [[ "$TARGET_BASE" == "$LOCAL_BASE" ]]; then
  echo "Installing $SKILL_NAME into LOCAL target ($TARGET_BASE)"
else
  echo "Installing $SKILL_NAME into $TARGET_BASE"
fi

# Find all SKILL.md files and validate them.
mapfile -t SKILL_FILES < <(find "$SOURCE_SKILLS_DIR" -type f -name SKILL.md)
for f in "${SKILL_FILES[@]}"; do
  validate_frontmatter "$f" || exit 1
done
echo "  ✓ ${#SKILL_FILES[@]} SKILL.md files validated"

if [[ $DRY_RUN -eq 1 ]]; then
  echo "[dry-run] would copy:"
  echo "  $SOURCE_SKILLS_DIR  →  $TARGET_SKILLS_DIR"
  if [[ -f "$SOURCE_COMMANDS_DIR/$SKILL_NAME.md" ]]; then
    echo "  $SOURCE_COMMANDS_DIR/$SKILL_NAME.md  →  $TARGET_COMMAND_FILE"
  fi
  echo "[dry-run] no changes made."
  exit 0
fi

mkdir -p "$TARGET_BASE/skills" "$TARGET_COMMANDS_DIR"

backup_existing() {
  local path="$1"
  if [[ -e "$path" ]]; then
    local ts
    ts=$(date +%s)
    local backup="${path}.bak.${ts}"
    cp -r "$path" "$backup"
    echo "  · backup: $backup"
  fi
}

backup_existing "$TARGET_SKILLS_DIR"
cp -r "$SOURCE_SKILLS_DIR" "$TARGET_SKILLS_DIR"
echo "  + $TARGET_SKILLS_DIR"

if [[ -f "$SOURCE_COMMANDS_DIR/$SKILL_NAME.md" ]]; then
  backup_existing "$TARGET_COMMAND_FILE"
  cp "$SOURCE_COMMANDS_DIR/$SKILL_NAME.md" "$TARGET_COMMAND_FILE"
  echo "  + $TARGET_COMMAND_FILE"
fi

# Stamp installedAt + version into the main SKILL.md so future updates can diff.
INSTALLED_AT=$(date -u +%Y-%m-%dT%H:%M:%SZ)
python3 - "$TARGET_SKILLS_DIR/SKILL.md" "$INSTALLED_AT" <<'PY' 2>/dev/null || true
import sys, re, datetime
path, installed_at = sys.argv[1], sys.argv[2]
with open(path) as f:
    content = f.read()
m = re.match(r'^(---\n)([\s\S]*?)(\n---\n?)', content)
if not m:
    sys.exit(0)
body = m.group(2)
if 'installedAt:' in body:
    sys.exit(0)
new_body = body + f'\ninstalledAt: "{installed_at}"'
new_content = content[:m.start()] + m.group(1) + new_body + m.group(3) + content[m.end():]
with open(path, 'w') as f:
    f.write(new_content)
PY

echo ""
echo "Done. Available in OpenCode when invoked from $PROJECT_ROOT as:"
echo "  /i18n-website scaffold|add-locale|add-page|audit|align|seo setup|seo check"
echo ""
echo "Re-run this script to update. Use --uninstall to remove."
echo "Use --global to also install into ~/.config/opencode/ (your user-level install)."