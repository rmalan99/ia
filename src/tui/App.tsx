import React, { useEffect, useRef, useState } from 'react';
import { Box, Text, render, useApp, useInput } from 'ink';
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
  phase: 'loading' | 'ready' | 'installing' | 'cancelling' | 'done' | 'error';
  error?: string;
  installedNow: string[];
  focused: number;
}

const ALL_TARGETS: AppState['activeTarget'][] = ['local', 'global-opencode', 'claude', 'codex', 'gemini', 'copilot'];

export async function renderTui(opts: AppProps): Promise<void> {
  const { waitUntilExit } = render(React.createElement(App, opts));
  await waitUntilExit();
}

export function App(props: AppProps): React.ReactElement {
  const { exit } = useApp();
  const operation = useRef(new AbortController());
  const installing = useRef(false);
  const [state, setState] = useState<AppState>({
    manifest: null,
    installed: [],
    selected: new Set<string>(),
    activeTarget: (ALL_TARGETS.includes(props.target as AppState['activeTarget'])
      ? props.target
      : 'local') as AppState['activeTarget'],
    phase: 'loading',
    installedNow: [],
    focused: 0,
  });

  useEffect(() => {
    const controller = operation.current;
    (async () => {
      try {
        const manifest = await fetchManifest(props.source, controller.signal);
        const installed = await getInstalledSkills(state.activeTarget);
        if (controller.signal.aborted) return;
        setState((s) => ({ ...s, manifest, installed, phase: 'ready' }));
      } catch (err) {
        if (controller.signal.aborted) return;
        setState((s) => ({ ...s, phase: 'error', error: (err as Error).message }));
      }
    })();
    return () => controller.abort(new Error('TUI closed'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (state.phase !== 'done') return;
    const timer = setTimeout(exit, 1_200);
    return () => clearTimeout(timer);
  }, [exit, state.phase]);

  useInput((input, key) => {
    if (input === 'q' || key.escape) {
      operation.current.abort(new Error('Operation cancelled'));
      if (installing.current) {
        setState((s) => ({ ...s, phase: 'cancelling' }));
        return;
      }
      exit();
      return;
    }
    if (state.phase !== 'ready' || !state.manifest) return;

    const skillCount = state.manifest.skills.length;
    if (skillCount > 0 && (key.upArrow || key.downArrow)) {
      const direction = key.upArrow ? -1 : 1;
      setState((s) => ({ ...s, focused: (s.focused + direction + skillCount) % skillCount }));
    } else if (input === ' ') {
      setState((s) => {
        const name = s.manifest?.skills[s.focused]?.name;
        if (!name) return s;
        const selected = new Set(s.selected);
        if (selected.has(name)) selected.delete(name);
        else selected.add(name);
        return { ...s, selected };
      });
    } else if (input === 'a') {
      setState((s) => ({ ...s, selected: new Set(s.manifest?.skills.map((skill) => skill.name) ?? []) }));
    } else if (input === 'n') {
      setState((s) => ({ ...s, selected: new Set() }));
    } else if (input === 't') {
      setState((s) => {
        const idx = ALL_TARGETS.indexOf(s.activeTarget);
        return { ...s, activeTarget: ALL_TARGETS[(idx + 1) % ALL_TARGETS.length] };
      });
    } else if (key.return && state.selected.size > 0) {
      void runInstall();
    }
  });

  async function runInstall() {
    if (!state.manifest) return;
    const controller = new AbortController();
    operation.current = controller;
    installing.current = true;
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
          signal: controller.signal,
        });
        if (controller.signal.aborted) {
          installing.current = false;
          exit();
          return;
        }
        installedNow.push(name);
      } catch (err) {
        if (controller.signal.aborted) {
          installing.current = false;
          exit();
          return;
        }
        setState((s) => ({ ...s, phase: 'error', error: `${name}: ${(err as Error).message}` }));
        return;
      }
    }
    if (controller.signal.aborted) return;
    installing.current = false;
    setState((s) => ({ ...s, phase: 'done', installedNow }));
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
      React.createElement(Text, { dimColor: true }, 'Press q or Escape to exit'),
    );
  }

  if (state.phase === 'installing' || state.phase === 'cancelling') {
    return React.createElement(
      Box,
      { paddingX: 1 },
      React.createElement(Spinner, { type: 'dots' }),
      React.createElement(Text, null, state.phase === 'cancelling' ? '  Cancelling after current filesystem operation…' : `  Installing ${state.selected.size} skill(s)…`),
      state.phase === 'installing' && React.createElement(Text, { dimColor: true }, '  q/Escape cancel'),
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
      focused: state.focused,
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
