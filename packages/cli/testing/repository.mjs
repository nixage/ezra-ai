import { spawnSync } from 'node:child_process';
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, sep } from 'node:path';

import { assertRelativePath } from '../bin/project/paths.mjs';
import toolkit from '../package.json' with { type: 'json' };

const source = join(import.meta.dirname, '..');
const tracker = new URL('./track-writes.mjs', import.meta.url).href;
export const fixtureResources = join(import.meta.dirname, 'fixtures/resources');

/** @param {string} root */
export function snapshot(root) {
  /** @type {Map<string, Buffer | string | null>} */
  const entries = new Map();
  const directories = [root];
  for (const directory of directories) {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name);
      const key = relative(root, path).replaceAll(sep, '/');
      if (entry.isDirectory()) {
        entries.set(key, null);
        directories.push(path);
      } else if (entry.isSymbolicLink()) {
        entries.set(key, readlinkSync(path));
      } else {
        entries.set(key, readFileSync(path));
      }
    }
  }
  return entries;
}

/**
 * @param {Record<string, string | Buffer>} files
 * @param {string} resourceSource Only package integration tests supply the actual resources directory.
 */
export function createRepository(files = {}, resourceSource = fixtureResources) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'ezra-ai-')));
  const projectRoot = join(root, 'consumer');
  const userHome = join(root, 'home');
  const codexHome = join(userHome, '.codex');
  const nodeModules = join(root, 'node_modules');
  const packageRoot = join(nodeModules, toolkit.name);
  const resourcesRoot = join(packageRoot, 'resources');
  const cleanup = () => rmSync(root, { recursive: true, force: true });

  try {
    mkdirSync(projectRoot);
    mkdirSync(userHome);
    for (const [path, bytes] of Object.entries(files)) {
      assertRelativePath(path);
      const file = join(projectRoot, path);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, bytes);
    }
    /** @param {string} path */
    const filter = (path) => !path.endsWith('.spec.ts') && !path.endsWith('.gitkeep');
    cpSync(join(source, 'bin'), join(packageRoot, 'bin'), { recursive: true, filter });
    cpSync(join(source, 'package.json'), join(packageRoot, 'package.json'));
    cpSync(resourceSource, resourcesRoot, { recursive: true, filter });

    for (const name of Object.keys(toolkit.dependencies)) {
      const target = join(nodeModules, name);
      mkdirSync(dirname(target), { recursive: true });
      symlinkSync(join(source, '../../node_modules', name), target, 'junction');
    }
  } catch (error) {
    cleanup();
    throw error;
  }

  /** @param {string[]} args */
  function runNode(...args) {
    return runNodeInProfile(codexHome, ...args);
  }

  /** @param {string | undefined} profile @param {string[]} args */
  function runNodeInProfile(profile, ...args) {
    const before = snapshot(projectRoot);
    const result = spawnSync(process.execPath, ['--import', tracker, ...args], {
      cwd: projectRoot,
      encoding: 'utf8',
      env: {
        ...process.env,
        HOME: userHome,
        USERPROFILE: userHome,
        CODEX_HOME: profile,
        FORCE_COLOR: undefined,
        NO_COLOR: '1',
      },
      stdio: ['ignore', 'pipe', 'pipe', 'pipe'],
    });
    if (result.error) throw result.error;
    const writes = result.output[3]?.toString().split('\n').filter(Boolean) ?? [];
    return {
      status: result.status,
      stdout: result.stdout,
      stderr: result.stderr,
      writes,
      before,
      after: snapshot(projectRoot),
    };
  }

  const cli = join(packageRoot, 'bin/index.mjs');

  /** @param {string[]} args */
  const run = (...args) => runNode(cli, ...args);

  /** @param {string | undefined} profile @param {string[]} args */
  const runInProfile = (profile, ...args) => runNodeInProfile(profile, cli, ...args);

  /**
   * Install the fault in the isolated CLI process, keeping the real filesystem and write tracker.
   * @param {string} script
   * @param {string[]} args
   */
  function runWithFault(script, ...args) {
    const setup = `
      import fs from 'node:fs';
      import { resolve } from 'node:path';
      import { syncBuiltinESMExports } from 'node:module';
      ${script}
      syncBuiltinESMExports();
    `;
    return runNode('--import', 'data:text/javascript,' + encodeURIComponent(setup), cli, ...args);
  }

  return {
    root,
    projectRoot,
    userHome,
    codexHome,
    packageRoot,
    resourcesRoot,
    run,
    runInProfile,
    runNode,
    runWithFault,
    cleanup,
  };
}
