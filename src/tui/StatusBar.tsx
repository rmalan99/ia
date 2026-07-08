import React from 'react';
import { Box, Text } from 'ink';

interface Props {
  selected: number;
  dryRun: boolean;
}

export function StatusBar({ selected, dryRun }: Props): React.ReactElement {
  return React.createElement(
    Box,
    { justifyContent: 'space-between' },
    React.createElement(Text, { dimColor: true }, `Selected: ${selected}`),
    React.createElement(
      Text,
      { dimColor: true, color: dryRun ? 'yellow' : undefined },
      dryRun ? 'DRY-RUN' : '',
    ),
  );
}