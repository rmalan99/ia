import { mkdtemp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { installSkill } from './installer.js';
import type { Skill } from './registry.js';

describe('installSkill', () => {
  const originalHome = process.env.HOME;
  afterEach(() => {
    process.env.HOME = originalHome;
  });

  it('copies a skill from an isolated local source and stamps its version', async () => {
    const root = await mkdtemp(join(tmpdir(), 'ia-installer-'));
    const source = join(root, 'source');
    const skillRoot = join(source, 'catalog', 'example', 'skill');
    await mkdir(skillRoot, { recursive: true });
    await writeFile(join(skillRoot, 'SKILL.md'), '---\nname: example\n---\n# Example\n');
    process.env.HOME = join(root, 'home');
    const skill: Skill = {
      name: 'example',
      version: '2.0.0',
      description: 'Example',
      triggers: [],
      repoPath: 'catalog/example',
      installs: { 'global-opencode': { skillsDir: 'skill', commandsDir: 'commands' } },
      dependencies: [],
      sizeKb: 1,
      license: 'MIT',
    };

    const result = await installSkill({ skill, target: 'global-opencode', source });

    expect(result.targetDir).toBe(join(root, 'home', '.config', 'opencode', 'skills', 'example'));
    expect(await readFile(join(result.targetDir, 'SKILL.md'), 'utf8')).toContain('version: "2.0.0"');
  });
});
