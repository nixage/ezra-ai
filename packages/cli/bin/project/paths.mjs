import { lstatSync, readdirSync, realpathSync } from 'node:fs';
import { join } from 'node:path';

export const codex = {
  id: 'codex',
  instructions: 'AGENTS.md',
  skills: '.agents/skills',
  agents: '.codex/agents',
};

export const docsDirectory = 'docs';
export const globalIndex = `${docsDirectory}/readme.md`;
export const moduleIds = Object.freeze(['foundation', 'typescript', 'angular', 'jest', 'playwright', 'capacitor']);

/**
 * Compare targets across case-insensitive filesystems without rewriting their names.
 * @param {string} path
 */
export function pathKey(path) {
  // Map ẞ to ß before expanding ß to SS and ſ to S. Keep reserved path keys lowercase.
  return path.normalize('NFC').toLowerCase().toUpperCase().toLowerCase().normalize('NFC');
}

/** @param {string} path */
export function displayPath(path) {
  if (!/[\p{Cc}\p{Zl}\p{Zp}]/u.test(path)) return path;
  // JSON leaves some Unicode line separators and control characters intact.
  return JSON.stringify(path).replace(
    /[\p{Cc}\p{Zl}\p{Zp}]/gu,
    (char) => '\\u' + char.charCodeAt(0).toString(16).padStart(4, '0'),
  );
}

/** @param {string} path */
export function assertRelativePath(path) {
  const invalid = path.split('/').some((part) => !part || part === '.' || part === '..');
  if (invalid || /[\\:\0\p{Surrogate}]/u.test(path)) {
    throw new Error(`Expected a relative file path with "/" separators, got "${path}".`);
  }
}

/**
 * Check every existing component, including a dangling link at the destination.
 * @param {string} root
 * @param {string} path
 */
export function resolveFile(root, path) {
  assertRelativePath(path);
  const base = realpathSync(root);
  const target = join(base, path);
  let current = base;
  for (const part of path.split('/')) {
    current = join(current, part);
    const entry = lstatSync(current, { throwIfNoEntry: false });
    if (!entry) break;
    if (entry.isSymbolicLink()) {
      throw new Error(`Path "${path}" crosses a symbolic link at "${current}".`);
    }
    if (entry.isFile() && entry.nlink > 1) {
      throw new Error(`Path "${path}" shares its contents with another hard link.`);
    }
    if (current === target ? !entry.isFile() : !entry.isDirectory()) {
      throw new Error(`Path "${path}" conflicts with "${current}".`);
    }
  }
  return target;
}

/** @param {string} directory */
function directoryNames(directory) {
  /** @type {Map<string, string[]>} */
  const names = new Map();
  for (const entry of readdirSync(directory)) {
    const key = pathKey(entry);
    const group = names.get(key) ?? [];
    group.push(entry);
    names.set(key, group);
  }
  return names;
}

/**
 * Check validated paths against existing names, including on case-sensitive filesystems.
 * @param {string} root
 * @param {Iterable<string>} paths
 */
export function assertNoPathAliases(root, paths) {
  /** @type {Map<string, ReturnType<typeof directoryNames>>} */
  const directories = new Map();
  for (const path of paths) {
    let directory = root;
    for (const part of path.split('/')) {
      const entries = directories.get(directory) ?? directoryNames(directory);
      directories.set(directory, entries);
      const matches = entries.get(pathKey(part));
      if (!matches) break;
      const alias = matches.find((entry) => entry !== part);
      if (alias) throw new Error(`Path "${path}" conflicts with "${join(directory, alias)}".`);
      directory = join(directory, part);
    }
  }
}
