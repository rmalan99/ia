import { mkdir, rm, cp } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { spawn } from 'node:child_process';

const FETCH_TIMEOUT_MS = 30_000;
const COMMAND_TIMEOUT_MS = 60_000;
const MAX_STDERR_LENGTH = 64 * 1024;

export interface OperationOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
}

export async function fetchRemoteFile(url: string, options: OperationOptions = {}): Promise<string> {
  const controller = new AbortController();
  const timeoutMs = options.timeoutMs ?? FETCH_TIMEOUT_MS;
  const timer = setTimeout(() => controller.abort(new Error(`Fetch timed out after ${timeoutMs}ms: ${url}`)), timeoutMs);
  const abort = () => controller.abort(options.signal?.reason ?? new Error('Operation cancelled'));
  options.signal?.addEventListener('abort', abort, { once: true });

  try {
    if (options.signal?.aborted) abort();
    const res = await fetch(url, { redirect: 'follow', signal: controller.signal });
    if (!res.ok) {
      throw new Error(`Failed to fetch ${url}: HTTP ${res.status} ${res.statusText}`);
    }
    return await res.text();
  } catch (error) {
    if (controller.signal.aborted && controller.signal.reason instanceof Error) {
      throw controller.signal.reason;
    }
    throw error;
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener('abort', abort);
  }
}

export interface ArchiveOptions {
  url: string;
  subpath: string;
  dest: string;
  signal?: AbortSignal;
  timeoutMs?: number;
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

  const archiveOut = join(dest, 'archive.tar');

  try {
    await run('git', ['clone', '--depth', '1', '--filter=blob:none', '--sparse', url, checkout], opts);
    await run('git', ['-C', checkout, 'sparse-checkout', 'set', subpath], opts);

    await mkdir(dest, { recursive: true });
    await run('git', ['-C', checkout, 'archive', '--format=tar', '--output', archiveOut, 'HEAD', '--', subpath], opts);
    await run('tar', ['-xf', archiveOut, '-C', dest], opts);

    const flattened = join(dest, subpath);
    if (existsSync(flattened) && flattened !== dest) {
      const { readdir } = await import('node:fs/promises');
      const entries = await readdir(flattened);
      for (const entry of entries) {
        await cp(join(flattened, entry), join(dest, entry), { recursive: true });
      }
      await rm(flattened, { recursive: true, force: true });
    }
  } finally {
    await rm(archiveOut, { force: true });
    await rm(checkout, { recursive: true, force: true });
  }
}

export function run(cmd: string, args: string[], options: OperationOptions = {}): Promise<void> {
  return new Promise((resolve, reject) => {
    const timeoutMs = options.timeoutMs ?? COMMAND_TIMEOUT_MS;
    const child = spawn(cmd, args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let stderr = '';
    let failure: Error | undefined;
    let killTimer: NodeJS.Timeout | undefined;
    const stop = (error: Error) => {
      if (failure) return;
      failure = error;
      child.kill('SIGTERM');
      killTimer = setTimeout(() => child.kill('SIGKILL'), 1_000);
      killTimer.unref();
    };
    const abort = () => stop(options.signal?.reason instanceof Error ? options.signal.reason : new Error('Operation cancelled'));
    const timer = setTimeout(() => stop(new Error(`${cmd} timed out after ${timeoutMs}ms`)), timeoutMs);

    if (options.signal?.aborted) abort();
    else options.signal?.addEventListener('abort', abort, { once: true });
    child.stderr?.on('data', (chunk) => {
      if (stderr.length < MAX_STDERR_LENGTH) stderr += chunk.toString().slice(0, MAX_STDERR_LENGTH - stderr.length);
    });
    child.on('error', (error) => {
      failure = failure ?? error;
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (killTimer) clearTimeout(killTimer);
      options.signal?.removeEventListener('abort', abort);
      if (failure) return reject(failure);
      if (code === 0) return resolve();
      reject(new Error(`${cmd} ${args.join(' ')} exited with code ${code}\n${stderr}`));
    });
  });
}
