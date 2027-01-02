import { homedir } from 'node:os';
import { join } from 'node:path';

import { Command, Option } from 'commander';

import toolkit from '../package.json' with { type: 'json' };
import { displayPath } from './project/paths.mjs';

export const usageHint = "Run 'ezra-ai --help' for usage.";

function profile() {
  const userHome = homedir();
  return { userHome, codexHome: process.env['CODEX_HOME']?.trim() || join(userHome, '.codex') };
}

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
      const changes = setup({ ...profile(), dryRun, force });
      const header = dryRun ? 'Dry run. No files written.' : 'Ezra setup complete.';
      const lines = changes.map(({ action, path }) => `${action} ${displayPath(path)}`);
      program.configureOutput().writeOut?.([header, ...(lines.length ? lines : ['No changes.'])].join('\n') + '\n');
    });

  program
    .command('reinstall')
    .description('restore managed resources in the active Codex profile')
    .option('--dry-run', 'preview recovery without prompting or writing files')
    .option('--yes', 'skip confirmation only, keeping all safety checks')
    .addHelpText(
      'after',
      `
Use setup for a first install. Reinstall requires the owner and manifest.
Review each path before confirming with y or yes. The default is No.
Local edits to files and the instructions block marked restore will be lost.
An adopt action puts an identical file under Ezra management without rewriting it.
A concurrent edit between the last read and replacement or deletion can be lost unnoticed.

A conflict stops the preview at the first error. Errors exit with status 1.
Completed changes stay on disk. Fix the cause, then use the same CLI version and profile.
Run ezra-ai reinstall --dry-run, review the actions and run ezra-ai reinstall.`,
    )
    .action(async ({ dryRun, yes }) => {
      const { reinstall } = await import('./commands/reinstall.mjs');
      await reinstall({ ...profile(), dryRun, yes, input: process.stdin, output: process.stdout });
    });

  return program;
}
