import { isUtf8 } from 'node:buffer';
import { createHash } from 'node:crypto';
import toolkit from '../../package.json' with { type: 'json' };
import { displayPath, pathKey } from '../project/paths.mjs';
const validHash = /^sha256:[a-f0-9]{64}$/;

/** @param {Buffer} bytes */
export const hash = (bytes) => 'sha256:' + createHash('sha256').update(bytes).digest('hex');

/** @param {string} path @param {Buffer} bytes @param {'setup'|'reinstall'} mode @returns {Record<string, unknown>} */
export function jsonObject(path, bytes, mode) {
  // Lossy decoding could turn a damaged key into a different file's path.
  if (!isUtf8(bytes)) throw new Error(`Invalid UTF-8 in "${displayPath(path)}".`);
  const text = bytes.toString('utf8');
  if (mode === 'reinstall') assertUniqueManifestKeys(path, text);
  try {
    const value = JSON.parse(text);
    if (value && typeof value === 'object' && !Array.isArray(value)) return value;
  } catch {
    // Report the path without printing user data.
  }
  throw new Error(`Invalid JSON object in "${displayPath(path)}".`);
}

/** @param {string} path @param {Buffer | undefined} bytes @param {(key: string) => boolean} owns @param {'setup'|'reinstall'} mode */
export function manifestData(path, bytes, owns, mode) {
  if (!bytes) {
    if (mode === 'reinstall')
      throw new Error(
        'Missing installation manifest "' + displayPath(path) + '". Follow interrupted setup recovery in this profile.',
      );
    return { files: new Map(), instructions: undefined };
  }
  const data = jsonObject(path, bytes, mode);
  const files = data['files'];
  const instructions = data['instructions'];
  if (
    data['schemaVersion'] !== 1 ||
    (mode === 'reinstall' && !isVersion(data['version'])) ||
    !files ||
    typeof files !== 'object' ||
    Array.isArray(files) ||
    typeof instructions !== 'string' ||
    !validHash.test(instructions)
  ) {
    throw new Error(`Invalid installation manifest "${displayPath(path)}".`);
  }
  const entries = Object.entries(files);
  if (mode === 'reinstall' && !entries.length) throw new Error('Empty file list in "' + displayPath(path) + '".');
  const seen = new Set();
  for (const [file, digest] of entries) {
    const key = pathKey(file);
    if (!owns(file) || seen.has(key) || typeof digest !== 'string' || !validHash.test(digest)) {
      throw new Error(`Invalid installed file entry in "${displayPath(path)}".`);
    }
    seen.add(key);
  }
  return { files: new Map(entries), instructions };
}

/** @param {Map<string,Buffer>} files @param {Buffer} block */
export function buildManifest(files, block) {
  return Buffer.from(
    JSON.stringify(
      {
        schemaVersion: 1,
        version: toolkit.version,
        instructions: hash(block),
        files: Object.fromEntries(
          [...files].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([path, bytes]) => [path, hash(bytes)]),
        ),
      },
      null,
      2,
    ) + '\n',
  );
}

// JSON.parse keeps only the final value of each key. Inspect the original tokens first.
// The full parse below remains responsible for validating JSON syntax.
/** @param {string} path @param {string} text */
export function assertUniqueManifestKeys(path, text) {
  /** @type {Set<string>[]} */
  const objects = [];
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '{') objects.push(new Set());
    if (text[i] === '}') objects.pop();
    if (text[i] !== '"') continue;
    const start = i;
    for (i++; i < text.length && text[i] !== '"'; i++) {
      if (text[i] === '\\') i++;
    }
    const end = i + 1;
    while (/\s/.test(text[i + 1] ?? '')) i++;
    const keys = objects.at(-1);
    if (text[i + 1] !== ':' || !keys) continue;
    let name;
    try {
      name = JSON.parse(text.slice(start, end));
    } catch {
      throw new Error('Invalid JSON key in "' + displayPath(path) + '".');
    }
    if (keys.has(name)) throw new Error('Duplicate JSON key in "' + displayPath(path) + '".');
    keys.add(name);
  }
}

/** @param {unknown} value */
function isVersion(value) {
  if (typeof value !== 'string') return false;
  const match = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([\w.-]+))?(?:\+([\w.-]+))?$/.exec(value);
  if (!match) return false;
  const identifiers = /^[A-Za-z0-9-]+$/;
  return (
    (!match[4] || match[4].split('.').every((part) => identifiers.test(part) && !/^0\d+$/.test(part))) &&
    (!match[5] || match[5].split('.').every((part) => identifiers.test(part)))
  );
}
