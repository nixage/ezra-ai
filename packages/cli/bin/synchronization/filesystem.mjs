import { lstatSync, statSync, realpathSync, readFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, parse, relative, sep } from 'node:path';
import { assertNoPathAliases, assertRelativePath, displayPath, resolveFile, pathKey } from '../project/paths.mjs';

/** @param {Buffer | undefined} left @param {Buffer | undefined} right */
export const same = (left, right) =>
  left === right || (left !== undefined && right !== undefined && left.equals(right));

/** @param {string} root @param {string} file */
export const relativeFile = (root, file) => relative(root, file).split(sep).join('/');

/** @param {string} path @returns {string} */
export function canonicalDirectory(path) {
  if (!isAbsolute(path)) throw new Error(`Expected an absolute directory: "${displayPath(path)}".`);
  if (lstatSync(path, { throwIfNoEntry: false })) {
    if (!statSync(path).isDirectory()) throw new Error(`Expected a directory: "${displayPath(path)}".`);
    return realpathSync(path);
  }
  return join(canonicalDirectory(dirname(path)), basename(path));
}

/** @param {string} root @param {string} path */
export function verifyPath(root, path) {
  const target = relativeFile(root, path);
  assertRelativePath(target);
  // Check path components without listing ancestors of the selected home or profile.
  const volumeRoot = parse(path).root;
  resolveFile(volumeRoot, relativeFile(volumeRoot, path));
  if (lstatSync(root, { throwIfNoEntry: false })) assertNoPathAliases(root, [target]);
}

/** @param {string} root @param {string} path */
export function currentFile(root, path) {
  verifyPath(root, path);
  try {
    return readFileSync(path);
  } catch (error) {
    if (/** @type {NodeJS.ErrnoException} */ (error).code !== 'ENOENT') throw error;
    return undefined;
  }
}

/** @param {string} root @param {string} file */
export function inside(root, file) {
  const path = relative(root, file);
  return path !== '' && path !== '..' && !path.startsWith(`..${sep}`) && !isAbsolute(path);
}

// Existing-directory checks cannot see aliases between two paths that are both new.
/** @param {Iterable<string>} paths */
export function assertNoPlannedPathAliases(paths) {
  /** @type {Map<string, {path: string, file: boolean}>} */
  const prefixes = new Map();
  for (const path of paths) {
    for (let part = path; part !== dirname(part); part = dirname(part)) {
      const key = pathKey(part);
      const file = part === path;
      const seen = prefixes.get(key);
      if (seen) {
        if (seen.path !== part)
          throw new Error(`Conflicting installation paths "${displayPath(seen.path)}" and "${displayPath(part)}".`);
        if (seen.file !== file)
          throw new Error(
            `Conflicting installation paths require "${displayPath(part)}" as both a file and a directory. Use a CLI release with a compatible layout.`,
          );
        break;
      }
      prefixes.set(key, { path: part, file });
    }
  }
}
