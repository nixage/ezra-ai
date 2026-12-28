import { homedir } from 'node:os';
import { join } from 'node:path';

import { Command, Option } from 'commander';

import toolkit from '../package.json' with { type: 'json' };
import { displayPath } from './project/paths.mjs';

export const usageHint = "Run 'ezra-ai --help' for usage.";

export function createProgram() {
  const program = new Command('ezra-ai')
    .description('Install and update Ezra resources for your agent.')
    .version(toolkit.version)
    .enablePositionalOptions()
    .passThroughOptions()
    .showHelpAfterError(usageHint);

  program
    .command('setup')
    .description('install or update the user-level Ezra resources')
    .addOption(new Option('--agents <provider>', 'agent provider').choices(['codex']).default('codex'))
    .option('--dry-run', 'preview changes without writing files')
    .option('--force', 'adopt existing resources that exactly match the expected Ezra files')
    .action(async ({ dryRun, force }) => {
      const { setup } = await import('./commands/setup.mjs');
      const userHome = homedir();
      const codexHome = process.env['CODEX_HOME']?.trim() || join(userHome, '.codex');
      const changes = setup({ userHome, codexHome, dryRun, force });
      const header = dryRun ? 'Dry run. No files written.' : 'Ezra setup complete.';
      const lines = changes.map(({ action, path }) => `${action} ${displayPath(path)}`);
      program.configureOutput().writeOut?.([header, ...(lines.length ? lines : ['No changes.'])].join('\n') + '\n');
    });

  return program;
}
