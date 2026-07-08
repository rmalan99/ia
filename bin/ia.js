#!/usr/bin/env node
import { run } from '../dist/src/cli.js';

run(process.argv.slice(2)).catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});