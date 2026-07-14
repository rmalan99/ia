import { mkdtemp, readdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Skill } from './registry.js';

const { gitArchiveToDir } = vi.hoisted(() => ({ gitArchiveToDir: vi.fn() }));

vi.mock('./utils/git.js', () => ({
  fetchRemoteFile: vi.fn(),
  gitArchiveToDir,
}));

import { downloadSkillToCache, REPOSITORY_URL } from './registry.js';

const skill: Skill = {
  name: 'example',
  version: '1.0.0',
  description: 'Example',
  triggers: [],
  repoPath: 'skills/example/',
  installs: {},
  dependencies: [],
  sizeKb: 1,
  license: 'MIT',
};

describe('downloadSkillToCache', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it('passes a cloneable repository URL and publishes a complete cache entry', async () => {
    const cache = await mkdtemp(join(tmpdir(), 'ia-registry-'));
    gitArchiveToDir.mockImplementation(async ({ dest }) => writeFile(join(dest, 'SKILL.md'), '# Example'));

    const result = await downloadSkillToCache(skill, cache);

    expect(gitArchiveToDir).toHaveBeenCalledWith(expect.objectContaining({
      url: REPOSITORY_URL,
      subpath: 'skills/example',
    }));
    expect(result).toBe(join(cache, 'example', '1.0.0'));
    expect(await readdir(result)).toEqual(expect.arrayContaining(['.downloaded', 'SKILL.md']));
  });

  it('removes staging data when the archive operation fails', async () => {
    const cache = await mkdtemp(join(tmpdir(), 'ia-registry-'));
    gitArchiveToDir.mockImplementation(async ({ dest }) => {
      await writeFile(join(dest, 'partial'), 'incomplete');
      throw new Error('clone failed');
    });

    await expect(downloadSkillToCache(skill, cache)).rejects.toThrow('clone failed');

    expect(await readdir(join(cache, 'example'))).toEqual([]);
  });

  it.each([
    ['traversal name', { name: '../outside' }],
    ['absolute name', { name: '/tmp/outside' }],
    ['malicious version', { version: '../../victim' }],
  ])('rejects %s before touching the cache', async (_case, override) => {
    const cache = await mkdtemp(join(tmpdir(), 'ia-registry-'));

    await expect(downloadSkillToCache({ ...skill, ...override }, cache)).rejects.toThrow(/Invalid skill/);

    expect(gitArchiveToDir).not.toHaveBeenCalled();
    expect(await readdir(cache)).toEqual([]);
  });
});
