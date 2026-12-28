#!/usr/bin/env node

import { createProgram, usageHint } from './program.mjs';

const program = createProgram();

if (process.argv.length === 2) {
  program.help();
}

try {
  await program.parseAsync();
} catch (error) {
  // Let stdout drain even when a large dry run ends in conflicts.
  process.exitCode = 1;
  process.stderr.write(`error: ${error instanceof Error ? error.message : String(error)}\n${usageHint}\n`);
}
