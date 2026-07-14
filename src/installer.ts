import { cp, mkdir, readdir, rm, symlink, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join, resolve, basename, relative } from 'node:path';
import type { Skill } from './registry.js';
import { downloadSkillToCache } from './registry.js';

export type InstallTarget = 'local' | 'global-opencode' | 'claude' | 'codex' | 'gemini' | 'copilot';

export interface InstallOptions {
  skill: Skill;
  target: InstallTarget;
  dryRun?: boolean;
  symlink?: boolean;
  source?: string;
  signal?: AbortSignal;
}

export interface InstallResult {
  skill: string;
  version: string;
  target: InstallTarget;
  targetDir: string;
  files: string[];
  mode: 'copy' | 'symlink';
  dryRun: boolean;
}

export interface UninstallOptions {
  skill: Skill;
  target: InstallTarget;
  dryRun?: boolean;
}

export interface UninstallResult {
  skill: string;
  target: InstallTarget;
  targetDir: string;
  removed: string[];
  dryRun: boolean;
}

function targetBase(target: InstallTarget): string {
  switch (target) {
    case 'local':
      return join(process.cwd(), '.opencode');
    case 'global-opencode':
      return join(process.env.HOME ?? '~', '.config/opencode');
    case 'claude':
      return join(process.env.HOME ?? '~', '.claude');
    case 'codex':
      return join(process.env.HOME ?? '~', '.codex');
    case 'gemini':
      return join(process.env.HOME ?? '~', '.gemini');
    case 'copilot':
      return join(process.env.HOME ?? '~', '.copilot');
    default:
      throw new Error(`Unknown target: ${target}`);
  }
}

async function backupExisting(path: string, signal?: AbortSignal): Promise<string | null> {
  if (!existsSync(path)) return null;
  const ts = Math.floor(Date.now() / 1000);
  const backupPath = `${path}.bak.${ts}`;
  signal?.throwIfAborted();
  await cp(path, backupPath, { recursive: true });
  signal?.throwIfAborted();
  return backupPath;
}

function resolveSkillRoot(sourceRoot: string, skill: Skill): string {
  const candidate = join(sourceRoot, skill.repoPath);
  if (existsSync(candidate)) return candidate;
  const entries = require('node:fs').readdirSync(sourceRoot);
  for (const entry of entries) {
    const inner = join(sourceRoot, entry, skill.repoPath);
    if (existsSync(inner)) return inner;
  }
  throw new Error(
    `Could not locate skill "${skill.name}" at expected path "${skill.repoPath}" under ${sourceRoot}.`,
  );
}

export async function installSkill(opts: InstallOptions): Promise<InstallResult> {
  const { skill, target, dryRun = false, symlink: useSymlink = false, source: localSource, signal } = opts;
  const installTarget = skill.installs[target];
  if (!installTarget) {
    throw new Error(
      `Skill "${skill.name}" does not declare an install target for "${target}". Available: ${Object.keys(skill.installs).join(', ') || 'none'}`,
    );
  }

  const base = targetBase(target);
  const targetSkillsDir = join(base, 'skills', skill.name);
  const targetCommandsDir = join(base, 'commands');

  const sourceRoot = localSource
    ? resolveSkillRoot(resolve(localSource), skill)
    : await downloadSkillToCache(skill, undefined, signal);

  signal?.throwIfAborted();

  const sourceSkillsDir = join(sourceRoot, installTarget.skillsDir);
  const sourceCommandsDir = join(sourceRoot, installTarget.commandsDir);

  if (!existsSync(sourceSkillsDir)) {
    throw new Error(`Source skills dir not found: ${sourceSkillsDir}`);
  }

  const files: string[] = [];
  if (dryRun) {
    files.push(targetSkillsDir);
    await collectFiles(sourceSkillsDir, targetSkillsDir, files);
    if (existsSync(sourceCommandsDir)) {
      files.push(join(targetCommandsDir, `${skill.name}.md`));
    }
    return { skill: skill.name, version: skill.version, target, targetDir: targetSkillsDir, files, mode: useSymlink ? 'symlink' : 'copy', dryRun: true };
  }

  signal?.throwIfAborted();

  await mkdir(base, { recursive: true });
  signal?.throwIfAborted();
  await mkdir(join(base, 'skills'), { recursive: true });
  signal?.throwIfAborted();
  await mkdir(targetCommandsDir, { recursive: true });
  signal?.throwIfAborted();

  if (useSymlink) {
    if (existsSync(targetSkillsDir)) await rm(targetSkillsDir, { recursive: true, force: true });
    signal?.throwIfAborted();
    await symlink(sourceSkillsDir, targetSkillsDir);
    signal?.throwIfAborted();
    files.push(targetSkillsDir);
  } else {
    await backupExisting(targetSkillsDir, signal);
    await cp(sourceSkillsDir, targetSkillsDir, { recursive: true });
    signal?.throwIfAborted();
    await collectFiles(sourceSkillsDir, targetSkillsDir, files);
  }

  if (existsSync(sourceCommandsDir)) {
    const cmdSrc = join(sourceCommandsDir, `${skill.name}.md`);
    const cmdDest = join(targetCommandsDir, `${skill.name}.md`);
    if (existsSync(cmdSrc)) {
      await backupExisting(cmdDest, signal);
      await cp(cmdSrc, cmdDest);
      signal?.throwIfAborted();
      files.push(cmdDest);
    }
  }

  signal?.throwIfAborted();
  await stampInstalledVersion(targetSkillsDir, skill.version, signal);

  return { skill: skill.name, version: skill.version, target, targetDir: targetSkillsDir, files, mode: useSymlink ? 'symlink' : 'copy', dryRun: false };
}

export async function uninstallSkill(opts: UninstallOptions): Promise<UninstallResult> {
  const { skill, target, dryRun = false } = opts;
  const base = targetBase(target);
  const targetSkillsDir = join(base, 'skills', skill.name);
  const targetCommand = join(base, 'commands', `${skill.name}.md`);

  const removed: string[] = [];
  if (existsSync(targetSkillsDir)) removed.push(targetSkillsDir);
  if (existsSync(targetCommand)) removed.push(targetCommand);

  if (!dryRun) {
    if (existsSync(targetSkillsDir)) await rm(targetSkillsDir, { recursive: true, force: true });
    if (existsSync(targetCommand)) await rm(targetCommand, { force: true });
  }
  return { skill: skill.name, target, targetDir: targetSkillsDir, removed, dryRun };
}

async function collectFiles(src: string, dest: string, out: string[]): Promise<void> {
  const entries = await readdir(src, { withFileTypes: true });
  for (const e of entries) {
    const abs = join(dest, e.name);
    out.push(abs);
    if (e.isDirectory()) {
      await collectFiles(join(src, e.name), abs, out);
    }
  }
}

async function stampInstalledVersion(skillsDir: string, version: string, signal?: AbortSignal): Promise<void> {
  const skillMd = join(skillsDir, 'SKILL.md');
  if (!existsSync(skillMd)) return;
  const original = await readFile(skillMd, 'utf8');
  const stamped = injectFrontmatter(original, { installedAt: new Date().toISOString(), version });
  signal?.throwIfAborted();
  if (stamped !== original) await writeFile(skillMd, stamped, 'utf8');
}

function injectFrontmatter(content: string, fields: Record<string, string>): string {
  const match = content.match(/^(---\n)([\s\S]*?)(\n---\n?)/);
  if (!match) {
    const injected = ['---', ...Object.entries(fields).map(([k, v]) => `${k}: "${v}"`), '---', '', content].join('\n');
    return injected;
  }
  const [, open, body, close] = match;
  const lines = body.split('\n').filter((l) => l.trim().length > 0);
  const seen = new Set(lines.map((l) => l.split(':')[0]));
  for (const [k, v] of Object.entries(fields)) {
    if (seen.has(k)) continue;
    lines.push(`${k}: "${v}"`);
  }
  return `${open}${lines.join('\n')}\n${close}${content.slice(match[0].length)}`;
}

void dirname;
void basename;
void relative;
