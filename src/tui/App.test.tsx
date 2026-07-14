import React from 'react';
import { render } from 'ink-testing-library';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Manifest } from '../registry.js';

const mocks = vi.hoisted(() => ({
  fetchManifest: vi.fn(),
  getInstalledSkills: vi.fn(),
  installSkill: vi.fn(),
  exit: vi.fn(),
}));

vi.mock('ink', async (importOriginal) => ({
  ...await importOriginal<typeof import('ink')>(),
  useApp: () => ({ exit: mocks.exit }),
}));
vi.mock('../registry.js', async (importOriginal) => ({
  ...await importOriginal<typeof import('../registry.js')>(),
  fetchManifest: mocks.fetchManifest,
  getInstalledSkills: mocks.getInstalledSkills,
}));
vi.mock('../installer.js', () => ({ installSkill: mocks.installSkill }));

import { App } from './App.js';

const manifest: Manifest = {
  schemaVersion: 1,
  generatedAt: '2026-01-01T00:00:00.000Z',
  skills: ['first', 'second'].map((name) => ({
    name,
    version: '1.0.0',
    description: `${name} skill`,
    triggers: [],
    repoPath: `skills/${name}`,
    installs: { local: { skillsDir: '.', commandsDir: 'commands' } },
    dependencies: [],
    sizeKb: 1,
    license: 'MIT',
  })),
};

async function waitFor(assertion: () => void): Promise<void> {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    try {
      assertion();
      return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
  }
  assertion();
}

const settleEffects = () => new Promise((resolve) => setTimeout(resolve, 20));

describe('App', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it('navigates, toggles the focused skill, and installs the selection', async () => {
    mocks.fetchManifest.mockResolvedValue(manifest);
    mocks.getInstalledSkills.mockResolvedValue([]);
    mocks.installSkill.mockResolvedValue({});
    const app = render(React.createElement(App, { target: 'local' }));
    await waitFor(() => expect(app.lastFrame()).toContain('IA Skills Marketplace'));
    await settleEffects();

    app.stdin.write('\u001B[B');
    await waitFor(() => expect(app.lastFrame()).toContain('> [ ] second'));
    await settleEffects();
    app.stdin.write(' ');
    await waitFor(() => expect(app.lastFrame()).toContain('> [x] second'));
    await settleEffects();
    app.stdin.write('\r');

    await waitFor(() => expect(mocks.installSkill).toHaveBeenCalledWith(expect.objectContaining({
      skill: expect.objectContaining({ name: 'second' }),
      signal: expect.any(AbortSignal),
    })));
    await waitFor(() => expect(app.lastFrame()).toContain('Installed 1 skill(s)'));
    app.unmount();
  });

  it('allows quitting and aborts while the registry is loading', async () => {
    let signal: AbortSignal | undefined;
    mocks.fetchManifest.mockImplementation((_source, receivedSignal) => {
      signal = receivedSignal;
      return new Promise(() => undefined);
    });
    const app = render(React.createElement(App, { target: 'local' }));
    await waitFor(() => expect(signal).toBeDefined());

    app.stdin.write('q');

    await waitFor(() => expect(signal?.aborted).toBe(true));
    app.unmount();
  });

  it('renders failures and exits through Ink without calling process.exit', async () => {
    mocks.fetchManifest.mockRejectedValue(new Error('registry unavailable'));
    const processExit = vi.spyOn(process, 'exit').mockImplementation((() => undefined) as never);
    const app = render(React.createElement(App, { target: 'local' }));
    await waitFor(() => expect(app.lastFrame()).toContain('Error: registry unavailable'));
    await settleEffects();

    app.stdin.write('q');

    await settleEffects();
    expect(processExit).not.toHaveBeenCalled();
    processExit.mockRestore();
    app.unmount();
  });

  it('allows cancelling an active installation', async () => {
    mocks.fetchManifest.mockResolvedValue(manifest);
    mocks.getInstalledSkills.mockResolvedValue([]);
    let installSignal: AbortSignal | undefined;
    let finishInstall!: () => void;
    mocks.installSkill.mockImplementation(({ signal }) => {
      installSignal = signal;
      return new Promise<void>((resolve) => { finishInstall = resolve; });
    });
    const app = render(React.createElement(App, { target: 'local' }));
    await waitFor(() => expect(app.lastFrame()).toContain('IA Skills Marketplace'));
    await settleEffects();
    app.stdin.write('a');
    await waitFor(() => expect(app.lastFrame()).toContain('Selected: 2'));
    await settleEffects();
    app.stdin.write('\r');
    await waitFor(() => expect(app.lastFrame()).toContain('Installing 2 skill(s)'));

    app.stdin.write('\u001B');

    await waitFor(() => expect(installSignal?.aborted).toBe(true));
    await waitFor(() => expect(app.lastFrame()).toContain('Cancelling after current filesystem operation'));
    expect(mocks.exit).not.toHaveBeenCalled();

    finishInstall();
    await waitFor(() => expect(mocks.exit).toHaveBeenCalledOnce());
    app.unmount();
  });
});
