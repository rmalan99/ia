import { cp, mkdir, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

export async function ensureDir(p: string): Promise<void> {
  if (!existsSync(p)) await mkdir(p, { recursive: true });
}

export async function backupPath(p: string): Promise<string | null> {
  if (!existsSync(p)) return null;
  const ts = Math.floor(Date.now() / 1000);
  const backupPath = `${p}.bak.${ts}`;
  await cp(p, backupPath, { recursive: true });
  return backupPath;
}

export async function safeRemove(p: string): Promise<boolean> {
  if (!existsSync(p)) return false;
  await rm(p, { recursive: true, force: true });
  return true;
}

export async function writeJson(path: string, data: unknown): Promise<void> {
  await ensureDir(join(path, '..'));
  await writeFile(path, JSON.stringify(data, null, 2) + '\n', 'utf8');
}