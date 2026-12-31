import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** @param {string} cwd */
export function resolveProjectRoot(cwd) {
  const directory = realpathSync(cwd);
  const result = spawnSync('git', ['rev-parse', '--show-toplevel'], {
    cwd: directory,
    encoding: 'utf8',
    env: { ...process.env, LC_ALL: 'C' },
  });
  if (result.error) throw result.error;
  if (result.status === 0) return realpathSync(result.stdout.replace(/\r?\n$/, ''));
  if (result.status === 128 && /^fatal: not a git repository\b/m.test(result.stderr)) return directory;
  throw new Error(`Cannot determine the project root for "${directory}". ${result.stderr.trim()}`);
}

export function defaultCodexHome() {
  return resolve(process.env['CODEX_HOME'] || join(homedir(), '.codex'));
}

/** @param {{ cwd: string, codexHome: string }} context */
export function resolveBrainstormDirectory({ cwd, codexHome }) {
  const root = resolveProjectRoot(cwd);
  const name =
    basename(root)
      .replace(/[^\w.-]/g, '-')
      .slice(0, 50) || 'project';
  const key = createHash('sha256').update(root).digest('hex').slice(0, 16);
  const home = resolve(codexHome);
  return join(existsSync(home) ? realpathSync(home) : home, 'ezra', 'brainstorms', `${name}-${key}`);
}

const entry = process.argv[1];
if (entry && existsSync(entry) && realpathSync(entry) === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv.length !== 2) throw new Error('Usage: node resolve-brainstorm-directory.mjs');
    console.log(resolveBrainstormDirectory({ cwd: process.cwd(), codexHome: defaultCodexHome() }));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
