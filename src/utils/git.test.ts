import { EventEmitter } from 'node:events';
import { afterEach, describe, expect, it, vi } from 'vitest';

const { spawn } = vi.hoisted(() => ({ spawn: vi.fn() }));
vi.mock('node:child_process', () => ({ spawn }));

import { fetchRemoteFile, run } from './git.js';

function childProcess() {
  const child = new EventEmitter() as EventEmitter & {
    stderr: EventEmitter;
    kill: (signal?: NodeJS.Signals) => boolean;
  };
  child.stderr = new EventEmitter();
  child.kill = vi.fn(() => true);
  return child;
}

describe('remote operations', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('aborts a fetch when its timeout expires', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', vi.fn((_url, init: RequestInit) => new Promise((_resolve, reject) => {
      init.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
    })));

    const request = fetchRemoteFile('https://example.test/manifest.json', { timeoutMs: 25 });
    const rejection = expect(request).rejects.toThrow('Fetch timed out after 25ms');
    await vi.advanceTimersByTimeAsync(25);

    await rejection;
  });

  it('terminates a subprocess on timeout and reports the timeout', async () => {
    vi.useFakeTimers();
    const child = childProcess();
    spawn.mockReturnValue(child);

    const command = run('git', ['clone'], { timeoutMs: 25 });
    await vi.advanceTimersByTimeAsync(25);
    expect(child.kill).toHaveBeenCalledWith('SIGTERM');
    child.emit('close', null);

    await expect(command).rejects.toThrow('git timed out after 25ms');
  });

  it('cancels a subprocess through AbortSignal', async () => {
    const child = childProcess();
    spawn.mockReturnValue(child);
    const controller = new AbortController();

    const command = run('git', ['clone'], { signal: controller.signal });
    controller.abort(new Error('user cancelled'));
    child.emit('close', null);

    await expect(command).rejects.toThrow('user cancelled');
    expect(child.kill).toHaveBeenCalledWith('SIGTERM');
  });
});
