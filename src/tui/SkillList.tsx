import React from 'react';
import { Box, Text } from 'ink';
import type { Skill, InstalledSkill } from '../registry.js';

interface Props {
  skills: Skill[];
  installed: InstalledSkill[];
  selected: Set<string>;
  focused: number;
}

export function SkillList({ skills, installed, selected, focused }: Props): React.ReactElement {
  const groups: Record<'installed-updates' | 'available' | 'available-new', Skill[]> = {
    'installed-updates': [],
    available: [],
    'available-new': [],
  };

  for (const skill of skills) {
    const inst = installed.find((i) => i.name === skill.name);
    if (inst && inst.version !== skill.version) groups['installed-updates'].push(skill);
    else if (!inst) groups['available-new'].push(skill);
    else groups.available.push(skill);
  }

  const renderSkill = (s: Skill, indent = 0) => {
    const inst = installed.find((i) => i.name === s.name);
    const isSelected = selected.has(s.name);
    const checkbox = isSelected ? '[x]' : '[ ]';
    const status = inst
      ? inst.version === s.version
        ? `installed v${inst.version}`
        : `installed v${inst.version} → v${s.version} (update)`
      : 'new';
    const statusColor = inst ? (inst.version === s.version ? 'green' : 'yellow') : 'cyan';
    const isFocused = skills[focused]?.name === s.name;

    return React.createElement(
      Box,
      { key: s.name, flexDirection: 'column', marginLeft: indent, marginBottom: 0 },
      React.createElement(
        Box,
        {},
        React.createElement(Text, { color: isFocused ? 'cyan' : isSelected ? 'green' : 'gray' }, `${isFocused ? '>' : ' '} ${checkbox} `),
        React.createElement(Text, { bold: true }, s.name.padEnd(20)),
        React.createElement(Text, { dimColor: true }, `v${s.version}`.padEnd(10)),
        React.createElement(Text, { color: statusColor }, status.padEnd(40)),
        React.createElement(Text, { dimColor: true }, `${s.sizeKb} KB`),
      ),
      React.createElement(
        Box,
        { marginLeft: 5 },
        React.createElement(Text, { dimColor: true }, s.description),
      ),
      React.createElement(
        Box,
        { marginLeft: 5 },
        React.createElement(Text, { dimColor: true, italic: true }, `triggers: ${s.triggers.join(', ')}`),
      ),
    );
  };

  const renderGroup = (label: string, items: Skill[]) => {
    if (!items.length) return null;
    return React.createElement(
      Box,
      { key: label, flexDirection: 'column', marginBottom: 1 },
      React.createElement(Text, { bold: true, color: 'magenta' }, label.toUpperCase()),
      ...items.map((s) => renderSkill(s, 2)),
    );
  };

  return React.createElement(
    Box,
    { flexDirection: 'column' },
    renderGroup('Installed (up to date)', groups.available),
    renderGroup('Installed (updates available)', groups['installed-updates']),
    renderGroup('Available (new)', groups['available-new']),
    React.createElement(
      Box,
      {},
      React.createElement(Text, { dimColor: true }, '↑↓ navigate · space toggle · enter install'),
    ),
  );
}
