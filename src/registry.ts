import { readFile, stat, writeFile, mkdir, rename, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fetchRemoteFile, gitArchiveToDir } from './utils/git.js';

export const REPO_OWNER = 'rmalan99';
export const REPO_NAME = 'ia';
export const REPO_BRANCH = 'main';
export const MANIFEST_URL = `https://raw.githubusercontent.com/${REPO_OWNER}/${REPO_NAME}/${REPO_BRANCH}/manifest.json`;
export const REPOSITORY_URL = `https://github.com/${REPO_OWNER}/${REPO_NAME}.git`;

export interface SkillInstallTarget {
  skillsDir: string;
  commandsDir: string;
}

export interface Skill {
  name: string;
  version: string;
  description: string;
  triggers: string[];
  repoPath: string;
  installs: Partial<Record<'local' | 'global-opencode' | 'claude' | 'codex' | 'gemini' | 'copilot', SkillInstallTarget>>;
  dependencies: string[];
  sizeKb: number;
  license: string;
}

export interface Manifest {
  schemaVersion: number;
  generatedAt: string;
  skills: Skill[];
}

export interface InstalledSkill {
  name: string;
  version: string;
  installedAt: string;
  source: 'local' | 'global-opencode' | 'claude' | 'codex' | 'gemini' | 'copilot';
  paths: string[];
}

export async function fetchManifest(sourceOverride?: string, signal?: AbortSignal): Promise<Manifest> {
  let path = sourceOverride;
  if (path) {
    const { stat } = await import('node:fs/promises');
    let s;
    try {
      s = await stat(path);
    } catch {
      throw new Error(`--source path not found: ${path}`);
    }
    if (s.isDirectory()) {
      const candidate = join(path, 'manifest.json');
      try {
        await stat(candidate);
      } catch {
        throw new Error(`--source is a directory but ${candidate} does not exist`);
      }
      path = candidate;
    }
  }
  const raw = path
    ? await readFile(path, 'utf8')
    : await fetchRemoteFile(MANIFEST_URL, { signal });
  const parsed = JSON.parse(raw) as Manifest;
  if (parsed.schemaVersion !== 1) {
    throw new Error(`Unsupported manifest schemaVersion ${parsed.schemaVersion}. Expected 1.`);
  }
  return parsed;
}

export function resolveTargetBase(target: string): string {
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

export async function getInstalledSkills(target: string): Promise<InstalledSkill[]> {
  const base = resolveTargetBase(target);
  const skillsRoot = join(base, 'skills');
  if (!existsSync(skillsRoot)) return [];

  const { readdir } = await import('node:fs/promises');
  const entries = await readdir(skillsRoot, { withFileTypes: true });
  const result: InstalledSkill[] = [];

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const skillMd = join(skillsRoot, entry.name, 'SKILL.md');
    if (!existsSync(skillMd)) continue;
    const meta = await readFrontmatter(skillMd);
    const paths: string[] = [skillMd];
    const commandPath = join(base, 'commands', `${entry.name}.md`);
    if (existsSync(commandPath)) paths.push(commandPath);
    result.push({
      name: entry.name,
      version: meta.version ?? '0.0.0',
      installedAt: meta.installedAt ?? '',
      source: target as InstalledSkill['source'],
      paths,
    });
  }
  return result;
}

interface Frontmatter {
  name?: string;
  version?: string;
  installedAt?: string;
}

async function readFrontmatter(filePath: string): Promise<Frontmatter> {
  const content = await readFile(filePath, 'utf8');
  const match = content.match(/^---\n([\s\S]*?)\n---/);
  if (!match) return {};
  const block = match[1];
  const result: Frontmatter = {};
  for (const line of block.split('\n')) {
    const m = line.match(/^(\w+):\s*(.*)$/);
    if (!m) continue;
    const [, key, value] = m;
    const trimmed = value.replace(/^["']|["']$/g, '').trim();
    if (key === 'name' || key === 'version' || key === 'installedAt') {
      (result as Record<string, string>)[key] = trimmed;
    }
  }
  return result;
}

export async function downloadSkillToCache(skill: Skill, cacheDir?: string, signal?: AbortSignal): Promise<string> {
  const safeSegment = (value: string, field: string) => {
    if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(value) || value === '.' || value === '..') {
      throw new Error(`Invalid skill ${field}: ${JSON.stringify(value)}`);
    }
    return value;
  };
  const base = resolve(cacheDir ?? join(tmpdir(), 'ia-skills'));
  const dest = resolve(base, safeSegment(skill.name, 'name'), safeSegment(skill.version, 'version'));
  const cacheRelative = relative(base, dest);
  if (!cacheRelative || cacheRelative.startsWith(`..${process.platform === 'win32' ? '\\' : '/'}`) || isAbsolute(cacheRelative)) {
    throw new Error('Skill cache destination escapes the cache root');
  }
  if (existsSync(join(dest, '.downloaded'))) return dest;
  const staging = `${dest}.tmp-${process.pid}-${Date.now()}`;

  signal?.throwIfAborted();
  await mkdir(dirname(staging), { recursive: true });
  signal?.throwIfAborted();
  await rm(staging, { recursive: true, force: true });
  signal?.throwIfAborted();
  await mkdir(staging, { recursive: true });
  try {
    await gitArchiveToDir({
      url: REPOSITORY_URL,
      subpath: skill.repoPath.replace(/\/$/, ''),
      dest: staging,
      signal,
    });
    signal?.throwIfAborted();
    await writeFile(join(staging, '.downloaded'), new Date().toISOString(), 'utf8');
    signal?.throwIfAborted();
    await rm(dest, { recursive: true, force: true });
    signal?.throwIfAborted();
    await rename(staging, dest);
    await stat(dest);
    return dest;
  } catch (error) {
    await rm(staging, { recursive: true, force: true });
    throw error;
  }
}

export { dirname };
