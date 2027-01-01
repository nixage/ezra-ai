import { displayPath, globalIndex } from '../project/paths.mjs';
import { hash } from './manifest.mjs';
const blockStart = '<!-- ezra-ai:start -->';
const blockEnd = '<!-- ezra-ai:end -->';
export const block = Buffer.from(
  `${blockStart}\nRead the [Ezra documentation index](ezra/${globalIndex}), relative to this global AGENTS.md, for shared instructions that apply to the task.\n${blockEnd}`,
);

/** @param {string} path @param {Buffer | undefined} current */
export function installedBlock(path, current) {
  const bytes = current ?? Buffer.alloc(0);
  // latin1 keeps match offsets equal to byte offsets, even for mixed encodings and line endings.
  const text = bytes.toString('latin1');
  // Count padded marker lines too, so a hidden inner pair cannot swallow personal text.
  const markers = [...text.matchAll(/^[ \t]*<!--[ \t]*ezra-ai:(?:start|end)[ \t]*-->[ \t]*$/gm)];
  if (!markers.length) return undefined;
  const [start, end] = markers;
  if (markers.length !== 2 || start?.[0] !== blockStart || end?.[0] !== blockEnd) {
    throw new Error(`Conflicting Ezra instructions block in "${displayPath(path)}". Review only that block and retry.`);
  }
  const from = start.index;
  const installed = bytes.subarray(from, end.index + blockEnd.length);
  return { from, installed };
}

/** @param {string} path @param {Buffer | undefined} current @param {string | undefined} previous @param {'setup'|'reinstall'} mode */
export function instructionsFile(path, current, previous, mode) {
  const bytes = current ?? Buffer.alloc(0);
  const found = installedBlock(path, current);
  if (!found) {
    return Buffer.concat([bytes, Buffer.from(bytes.length ? '\n\n' : ''), block, Buffer.from('\n')]);
  }
  const { from, installed } = found;
  if (!previous || (mode === 'setup' && !installed.equals(block) && hash(installed) !== previous)) {
    throw new Error(`Conflicting Ezra instructions block in "${displayPath(path)}". Review only that block and retry.`);
  }
  return Buffer.concat([bytes.subarray(0, from), block, bytes.subarray(from + installed.length)]);
}
