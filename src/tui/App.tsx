import React, { useEffect, useState } from 'react';
import { Box, Text } from 'ink';
import { render } from 'ink';
import Spinner from 'ink-spinner';
import { fetchManifest, getInstalledSkills, Manifest, InstalledSkill } from '../registry.js';
import { SkillList } from './SkillList.js';
import { TargetPicker } from './TargetPicker.js';
import { StatusBar } from './StatusBar.js';
import { installSkill } from '../installer.js';

interface AppProps {
  target: string;
  dryRun?: boolean;
  symlink?: boolean;
  source?: string;
}

interface AppState {
  manifest: Manifest | null;
  installed: InstalledSkill[];
  selected: Set<string>;
  activeTarget: 'local' | 'global-opencode' | 'claude' | 'codex' | 'gemini' | 'copilot';
  phase: 'loading' | 'ready' | 'installing' | 'done' | 'error';
  error?: string;
  installedNow: string[];
}

const ALL_TARGETS: AppState['activeTarget'][] = ['local', 'global-opencode', 'claude', 'codex', 'gemini', 'copilot'];

export async function renderTui(opts: AppProps): Promise<void> {
  const { waitUntilExit } = render(React.createElement(App, opts));
  await waitUntilExit();
}

export function App(props: AppProps): React.ReactElement {
  const [state, setState] = useState<AppState>({
    manifest: null,
    installed: [],
    selected: new Set<string>(),
    activeTarget: (ALL_TARGETS.includes(props.target as AppState['activeTarget'])
      ? props.target
      : 'local') as AppState['activeTarget'],
    phase: 'loading',
    installedNow: [],
  });

  useEffect(() => {
    (async () => {
      try {
        const manifest = await fetchManifest(props.source);
        const installed = await getInstalledSkills(state.activeTarget);
        setState((s) => ({ ...s, manifest, installed, phase: 'ready' }));
      } catch (err) {
        setState((s) => ({ ...s, phase: 'error', error: (err as Error).message }));
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (state.phase !== 'ready') return;
    const handler = (chunk: Buffer) => {
      const input = chunk.toString();
      if (input === '\u001b' || input === 'q') {
        process.exit(0);
      } else if (input === 'a') {
        setState((s) => {
          if (!s.manifest) return s;
          return { ...s, selected: new Set(s.manifest.skills.map((sk) => sk.name)) };
        });
      } else if (input === 'n') {
        setState((s) => ({ ...s, selected: new Set() }));
      } else if (input === 't') {
        setState((s) => {
          const idx = ALL_TARGETS.indexOf(s.activeTarget);
          const next = ALL_TARGETS[(idx + 1) % ALL_TARGETS.length];
          return { ...s, activeTarget: next };
        });
      } else if (input === '\r' || input === '\n') {
        if (state.selected.size > 0) void runInstall();
      } else if (input === ' ') {
        // spacebar toggles — but Ink can't easily highlight the focused row without focus mgmt.
        // No-op for now; users can use the binary CLI for fine-grained selection.
      }
    };
    process.stdin.on('data', handler);
    return () => {
      process.stdin.removeListener('data', handler);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.phase, state.selected, state.activeTarget, state.manifest]);

  async function runInstall() {
    if (!state.manifest) return;
    setState((s) => ({ ...s, phase: 'installing' }));
    const installedNow: string[] = [];
    for (const name of state.selected) {
      const skill = state.manifest!.skills.find((s) => s.name === name);
      if (!skill) continue;
      try {
        await installSkill({
          skill,
          target: state.activeTarget,
          dryRun: Boolean(props.dryRun),
          symlink: Boolean(props.symlink),
          source: props.source,
        });
        installedNow.push(name);
      } catch (err) {
        setState((s) => ({ ...s, phase: 'error', error: `${name}: ${(err as Error).message}` }));
        return;
      }
    }
    setState((s) => ({ ...s, phase: 'done', installedNow }));
    setTimeout(() => process.exit(0), 1200);
  }

  if (state.phase === 'loading') {
    return React.createElement(
      Box,
      { paddingX: 1 },
      React.createElement(Spinner, { type: 'dots' }),
      React.createElement(Text, null, '  Fetching registry…'),
    );
  }

  if (state.phase === 'error') {
    return React.createElement(
      Box,
      { paddingX: 1, flexDirection: 'column' },
      React.createElement(Text, { color: 'red' }, '✖ Error: ' + state.error),
      React.createElement(Text, { dimColor: true }, 'Press Ctrl-C to exit'),
    );
  }

  if (state.phase === 'installing') {
    return React.createElement(
      Box,
      { paddingX: 1 },
      React.createElement(Spinner, { type: 'dots' }),
      React.createElement(Text, null, `  Installing ${state.selected.size} skill(s)…`),
    );
  }

  if (state.phase === 'done') {
    return React.createElement(
      Box,
      { paddingX: 1, flexDirection: 'column' },
      React.createElement(Text, { color: 'green' }, `✓ Installed ${state.installedNow.length} skill(s)`),
      ...state.installedNow.map((n) => React.createElement(Text, { key: n }, `  + ${n}`)),
    );
  }

  return React.createElement(
    Box,
    { flexDirection: 'column', paddingX: 1 },
    React.createElement(
      Box,
      { marginBottom: 1 },
      React.createElement(Text, { bold: true }, 'IA Skills Marketplace '),
      React.createElement(
        Text,
        { dimColor: true },
        `· ${state.manifest!.skills.length} skills · ${state.installed.length} installed`,
      ),
    ),
    React.createElement(SkillList, {
      skills: state.manifest!.skills,
      installed: state.installed,
      selected: state.selected,
    }),
    React.createElement(Box, { marginTop: 1 }, React.createElement(TargetPicker, { active: state.activeTarget })),
    React.createElement(StatusBar, { selected: state.selected.size, dryRun: Boolean(props.dryRun) }),
    React.createElement(
      Box,
      { marginTop: 1 },
      React.createElement(
        Text,
        { dimColor: true },
        'a select all · n clear · t cycle target · ENTER install · q quit',
      ),
    ),
  );
}