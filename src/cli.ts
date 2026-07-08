import meow from 'meow';
import { fetchManifest, getInstalledSkills, resolveTargetBase } from './registry.js';
import { installSkill, uninstallSkill } from './installer.js';
import { renderTui } from './tui/App.js';

const HELP = `
    Usage
      $ ia                       Open the TUI skill picker
      $ ia list                  List skills available in the registry
      $ ia search <query>        Search skills by name / trigger
      $ ia install <name>        Install a single skill (non-interactive)
      $ ia uninstall <name>      Remove an installed skill
      $ ia update [name]         Update one or all installed skills
      $ ia doctor                Diagnose install target paths and perms

    Targets (where to install)
      local            ${'$(pwd)/.opencode/'} (default — project-local, never touches ~/)
      global-opencode  ~/.config/opencode/ (your global OpenCode install)

    Options
      --target <name>   Install target: local (default), global-opencode, claude, codex
      --dry-run         Print what would happen without copying anything
      --symlink         Symlink the skill into the target instead of copying
      --source <path>   Use a local path as the source (for development)
      --json            Machine-readable output for list / search / update
      --help            Show this help
      --version         Print CLI version
`;

type TargetName = 'local' | 'global-opencode' | 'claude' | 'codex' | 'gemini' | 'copilot';
const VALID_TARGETS: TargetName[] = ['local', 'global-opencode', 'claude', 'codex', 'gemini', 'copilot'];

interface CliFlags {
  target: TargetName;
  dryRun: boolean;
  symlink: boolean;
  source?: string;
  json: boolean;
  help?: boolean;
  version?: boolean;
}

function parse(argv: string[]) {
  const cli = meow(HELP, {
    autoHelp: false,
    autoVersion: false,
    importMeta: import.meta,
    booleanDefault: undefined,
    flags: {
      target: { type: 'string', default: 'local' },
      dryRun: { type: 'boolean', default: false },
      symlink: { type: 'boolean', default: false },
      source: { type: 'string' },
      json: { type: 'boolean', default: false },
      help: { type: 'boolean', default: false },
      version: { type: 'boolean', default: false },
    },
  });
  const targetRaw = (cli.flags.target as string) ?? 'local';
  const target = (VALID_TARGETS.includes(targetRaw as TargetName) ? targetRaw : 'local') as TargetName;
  const flags: CliFlags = {
    target,
    dryRun: Boolean(cli.flags.dryRun),
    symlink: Boolean(cli.flags.symlink),
    source: cli.flags.source as string | undefined,
    json: Boolean(cli.flags.json),
    help: Boolean(cli.flags.help),
    version: Boolean(cli.flags.version),
  };
  return { flags, input: cli.input, showHelp: cli.showHelp, showVersion: cli.showVersion };
}

export async function run(argv: string[]): Promise<void> {
  const { flags, input, showHelp, showVersion } = parse(argv);
  const [cmd, ...rest] = input;

  if (flags.help) {
    showHelp(0);
    return;
  }
  if (flags.version) {
    showVersion();
    return;
  }

  switch (cmd) {
    case undefined:
      await renderTui({
        target: flags.target,
        dryRun: flags.dryRun,
        symlink: flags.symlink,
        source: flags.source,
      });
      return;

    case 'list':
      return runList(flags);

    case 'search':
      return runSearch(rest.join(' '), flags);

    case 'install':
      return runInstall(rest[0], flags);

    case 'uninstall':
      return runUninstall(rest[0], flags);

    case 'update':
      return runUpdate(rest[0], flags);

    case 'doctor':
      return runDoctor(flags);

    default:
      console.error(`Unknown command: ${cmd ?? '(empty)'}`);
      console.error(`\nRun \`ia --help\` to see available commands.`);
      process.exit(2);
  }
}

async function runList(flags: CliFlags) {
  const manifest = await fetchManifest(flags.source);
  const installed = await getInstalledSkills(flags.target);
  const rows = manifest.skills.map((s) => ({
    name: s.name,
    version: s.version,
    installed: installed.find((i) => i.name === s.name)?.version ?? null,
    description: s.description,
    triggers: s.triggers,
  }));
  if (flags.json) {
    console.log(JSON.stringify(rows, null, 2));
    return;
  }
  console.log(`${rows.length} skills available in registry:\n`);
  for (const r of rows) {
    const status = r.installed ? `installed v${r.installed}` : 'available';
    console.log(`  ${r.name.padEnd(20)} v${r.version.padEnd(8)} ${status}`);
    console.log(`    ${r.description}`);
    if (r.triggers.length) console.log(`    triggers: ${r.triggers.join(', ')}`);
  }
}

async function runSearch(query: string, flags: CliFlags) {
  if (!query) throw new Error('search requires a query, e.g. `ia search i18n`');
  const manifest = await fetchManifest(flags.source);
  const q = query.toLowerCase();
  const matches = manifest.skills.filter((s) => {
    return (
      s.name.toLowerCase().includes(q) ||
      s.description.toLowerCase().includes(q) ||
      s.triggers.some((t) => t.toLowerCase().includes(q))
    );
  });
  if (flags.json) {
    console.log(JSON.stringify(matches, null, 2));
    return;
  }
  console.log(`${matches.length} match(es) for "${query}":\n`);
  for (const m of matches) console.log(`  ${m.name} v${m.version} — ${m.description}`);
}

async function runInstall(name: string | undefined, flags: CliFlags) {
  if (!name) throw new Error('install requires a skill name, e.g. `ia install i18n-website`');
  const manifest = await fetchManifest(flags.source);
  const skill = manifest.skills.find((s) => s.name === name);
  if (!skill) throw new Error(`Skill "${name}" not found in registry. Run \`ia list\`.`);
  const result = await installSkill({
    skill,
    target: flags.target,
    dryRun: flags.dryRun,
    symlink: flags.symlink,
    source: flags.source,
  });
  if (flags.json) {
    console.log(JSON.stringify(result, null, 2));
    return;
  }
  if (flags.dryRun) {
    console.log(`[dry-run] Would install ${skill.name} v${skill.version} into ${result.targetDir}`);
    for (const f of result.files) console.log(`  + ${f}`);
    return;
  }
  console.log(`Installed ${skill.name} v${skill.version} into ${result.targetDir}`);
  for (const f of result.files) console.log(`  + ${f}`);
  if (flags.target === 'local') {
    console.log(`\nRe-run with --target global-opencode to also install it into your user-level OpenCode config.`);
  }
}

async function runUninstall(name: string | undefined, flags: CliFlags) {
  if (!name) throw new Error('uninstall requires a skill name');
  const manifest = await fetchManifest(flags.source);
  const skill = manifest.skills.find((s) => s.name === name);
  if (!skill) throw new Error(`Skill "${name}" not found in registry.`);
  const result = await uninstallSkill({
    skill,
    target: flags.target,
    dryRun: flags.dryRun,
  });
  if (flags.dryRun) {
    console.log(`[dry-run] Would remove ${result.removed.length} paths from ${result.targetDir}`);
    for (const p of result.removed) console.log(`  - ${p}`);
    return;
  }
  console.log(`Uninstalled ${skill.name} from ${result.targetDir}`);
  for (const p of result.removed) console.log(`  - ${p}`);
}

async function runUpdate(name: string | undefined, flags: CliFlags) {
  const manifest = await fetchManifest(flags.source);
  const installed = await getInstalledSkills(flags.target);
  const targets = name
    ? installed.filter((i) => i.name === name)
    : installed.filter((i) => manifest.skills.some((s) => s.name === i.name));
  if (!targets.length) {
    console.log(name ? `${name} is not installed.` : 'Nothing installed to update.');
    return;
  }
  for (const inst of targets) {
    const remote = manifest.skills.find((s) => s.name === inst.name);
    if (!remote) continue;
    if (remote.version === inst.version) {
      console.log(`${inst.name}: already at v${inst.version}`);
      continue;
    }
    console.log(`${inst.name}: ${inst.version} → ${remote.version}`);
    await runInstall(inst.name, flags);
  }
}

async function runDoctor(flags: CliFlags) {
  const cwd = process.cwd();
  const target = flags.target;
  const targetBasePath = resolveTargetBase(target);

  console.log(`Working directory: ${cwd}`);
  console.log(`\nActive target: ${target}`);
  console.log(`  Base path:    ${targetBasePath}`);
  console.log(`  exists:       ${await exists(targetBasePath)}`);
  console.log(`  Skills dir:   ${targetBasePath}/skills`);
  console.log(`  Commands:     ${targetBasePath}/commands`);

  console.log(`\nInstalled (${target}):`);
  const installed = await getInstalledSkills(target);
  if (!installed.length) console.log('  (none)');
  for (const i of installed) console.log(`  - ${i.name} v${i.version}`);

  console.log(`\nOther targets (read-only):`);
  for (const t of VALID_TARGETS) {
    if (t === target) continue;
    const base = resolveTargetBase(t);
    const inst = await getInstalledSkills(t);
    if (inst.length === 0 && !await exists(base)) continue;
    console.log(`  ${t}: ${base}  (${inst.length} installed)`);
  }

  console.log(`\nSource flag: ${flags.source ?? '(remote: GitHub)'}`);
  const manifest = await fetchManifest(flags.source);
  console.log(`Registry has ${manifest.skills.length} skill(s).`);
}

async function exists(p: string): Promise<boolean> {
  try {
    const { stat } = await import('node:fs/promises');
    await stat(p);
    return true;
  } catch {
    return false;
  }
}