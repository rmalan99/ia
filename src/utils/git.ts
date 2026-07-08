import { mkdir, rm, cp } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { spawn } from 'node:child_process';

export async function fetchRemoteFile(url: string): Promise<string> {
  // Prefer native fetch (Node 18+).
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok) {
    throw new Error(`Failed to fetch ${url}: HTTP ${res.status} ${res.statusText}`);
  }
  return res.text();
}

export interface ArchiveOptions {
  url: string;
  subpath: string;
  dest: string;
}

export async function gitArchiveToDir(opts: ArchiveOptions): Promise<void> {
  // We use `git archive` against a sparse local clone so we don't depend on tar / curl.
  // Strategy:
  //   1. Make a shallow + sparse + blobless clone at <dest>/.git-checkout
  //   2. `git archive` the subpath into <dest>/<subpath>
  //   3. Move files to <dest> root, remove the .git-checkout dir.
  const { url, subpath, dest } = opts;
  const checkout = join(dest, '.git-checkout');

  if (existsSync(checkout)) await rm(checkout, { recursive: true, force: true });

  await run('git', ['clone', '--depth', '1', '--filter=blob:none', '--sparse', url, checkout]);
  await run('git', ['-C', checkout, 'sparse-checkout', 'set', subpath]);

  // Use `git archive` so we extract only the subpath into dest.
  // git archive needs a tree-ish + pathspecs.
  await mkdir(dest, { recursive: true });
  const archiveOut = join(dest, 'archive.tar');
  await run('git', ['-C', checkout, 'archive', '--format=tar', '--output', archiveOut, 'HEAD', '--', subpath]);

  await run('tar', ['-xf', archiveOut, '-C', dest]);
  await rm(archiveOut, { force: true });
  await rm(checkout, { recursive: true, force: true });

  // git archive preserves the subpath prefix; flatten it.
  const flattened = join(dest, subpath);
  if (existsSync(flattened) && flattened !== dest) {
    const { readdir } = await import('node:fs/promises');
    const entries = await readdir(flattened);
    for (const entry of entries) {
      const from = join(flattened, entry);
      const to = join(dest, entry);
      await cp(from, to, { recursive: true });
    }
    await rm(flattened, { recursive: true, force: true });
  }
}

function run(cmd: string, args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let stderr = '';
    child.stderr.on('data', (chunk) => (stderr += chunk.toString()));
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) return resolve();
      reject(new Error(`${cmd} ${args.join(' ')} exited with code ${code}\n${stderr}`));
    });
  });
}