import React from 'react';
import { Box, Text } from 'ink';

interface Props {
  active: 'local' | 'global-opencode' | 'claude' | 'codex' | 'gemini' | 'copilot';
}

const TARGETS: Props['active'][] = ['local', 'global-opencode', 'claude', 'codex', 'gemini', 'copilot'];

export function TargetPicker({ active }: Props): React.ReactElement {
  return React.createElement(
    Box,
    { flexDirection: 'column' },
    React.createElement(
      Box,
      {},
      React.createElement(Text, {}, 'Target: '),
      ...TARGETS.map((t) => {
        const isActive = t === active;
        const supported = t === 'local';
        const label = `[${isActive ? '✓' : ' '}] ${t}${supported ? '' : ' (planned)'}`;
        return React.createElement(
          Text,
          { key: t, color: isActive ? 'green' : supported ? undefined : 'gray', dimColor: !supported && !isActive },
          label + '  ',
        );
      }),
    ),
    React.createElement(
      Text,
      { dimColor: true },
      active === 'local'
        ? '→ $(pwd)/.opencode  (project-local, never touches ~/)'
        : active === 'global-opencode'
          ? '→ ~/.config/opencode/  (your global OpenCode install)'
          : '',
    ),
  );
}