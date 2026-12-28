import { createHash, randomUUID } from 'node:crypto';
import {
  chmodSync,
  closeSync,
  linkSync,
  lstatSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { basename, dirname, isAbsolute, join, parse, relative, sep } from 'node:path';

import toolkit from '../../package.json' with { type: 'json' };
import { agentFields } from '../content/agent.mjs';
import { frontmatter } from '../content/markdown.mjs';
import {
  assertNoPathAliases,
  assertRelativePath,
  displayPath,
  docsDirectory,
  globalIndex,
  pathKey,
  resolveFile,
} from '../project/paths.mjs';
import { buildSetupFiles, resolvePackageResources } from '../project/resources.mjs';

const blockStart = '<!-- ezra-ai:start -->';
const blockEnd = '<!-- ezra-ai:end -->';
const block = Buffer.from(
  `${blockStart}\nRead the [Ezra documentation index](ezra/${globalIndex}), relative to this global AGENTS.md, for shared instructions that apply to the task.\n${blockEnd}`,
);
const validHash = /^sha256:[a-f0-9]{64}$/;

/** @param {Buffer} bytes */
const hash = (bytes) => 'sha256:' + createHash('sha256').update(bytes).digest('hex');

/** @param {Buffer | undefined} left @param {Buffer | undefined} right */
const same = (left, right) => left === right || (left !== undefined && right !== undefined && left.equals(right));

/** @param {string} root @param {string} file */
const relativeFile = (root, file) => relative(root, file).split(sep).join('/');

/** @param {string} path @returns {string} */
function canonicalDirectory(path) {
  if (!isAbsolute(path)) throw new Error(`Expected an absolute directory: "${displayPath(path)}".`);
  if (lstatSync(path, { throwIfNoEntry: false })) {
    if (!statSync(path).isDirectory()) throw new Error(`Expected a directory: "${displayPath(path)}".`);
    return realpathSync(path);
  }
  return join(canonicalDirectory(dirname(path)), basename(path));
}

/** @param {string} root @param {string} path */
function verifyPath(root, path) {
  const target = relativeFile(root, path);
  assertRelativePath(target);
  // Check path components without listing ancestors of the selected home or profile.
  const volumeRoot = parse(path).root;
  resolveFile(volumeRoot, relativeFile(volumeRoot, path));
  if (lstatSync(root, { throwIfNoEntry: false })) assertNoPathAliases(root, [target]);
}

/** @param {string} root @param {string} path */
function currentFile(root, path) {
  verifyPath(root, path);
  try {
    return readFileSync(path);
  } catch (error) {
    if (/** @type {NodeJS.ErrnoException} */ (error).code !== 'ENOENT') throw error;
    return undefined;
  }
}

/** @param {string} path @param {Buffer} bytes @returns {Record<string, unknown>} */
function jsonObject(path, bytes) {
  try {
    const value = JSON.parse(bytes.toString('utf8'));
    if (value && typeof value === 'object' && !Array.isArray(value)) return value;
  } catch {
    // Report the path without printing user data.
  }
  throw new Error(`Invalid JSON object in "${displayPath(path)}".`);
}

/** @param {string} path @param {Buffer | undefined} bytes @param {(key: string) => boolean} owns */
function manifestData(path, bytes, owns) {
  if (!bytes) return { files: new Map(), instructions: undefined };
  const data = jsonObject(path, bytes);
  const files = data['files'];
  const instructions = data['instructions'];
  if (
    data['schemaVersion'] !== 1 ||
    !files ||
    typeof files !== 'object' ||
    Array.isArray(files) ||
    typeof instructions !== 'string' ||
    !validHash.test(instructions)
  ) {
    throw new Error(`Invalid installation manifest "${displayPath(path)}".`);
  }
  const entries = Object.entries(files);
  const seen = new Set();
  for (const [file, digest] of entries) {
    const key = pathKey(file);
    if (!owns(file) || seen.has(key) || typeof digest !== 'string' || !validHash.test(digest)) {
      throw new Error(`Invalid installed file "${displayPath(file)}" in "${displayPath(path)}".`);
    }
    seen.add(key);
  }
  return { files: new Map(entries), instructions };
}

/** @param {string} path @param {Buffer | undefined} current @param {string | undefined} previous */
function instructionsFile(path, current, previous) {
  const bytes = current ?? Buffer.alloc(0);
  // latin1 keeps match offsets equal to byte offsets, even for mixed encodings and line endings.
  const text = bytes.toString('latin1');
  const starts = [...text.matchAll(/^<!-- ezra-ai:start -->(?=\r?$)/gm)];
  const ends = [...text.matchAll(/^<!-- ezra-ai:end -->(?=\r?$)/gm)];
  const from = starts[0]?.index;
  const end = ends[0]?.index;
  if (starts.length === 0 && ends.length === 0) {
    return Buffer.concat([bytes, Buffer.from(bytes.length ? '\n\n' : ''), block, Buffer.from('\n')]);
  }
  if (starts.length !== 1 || ends.length !== 1 || from === undefined || end === undefined || from >= end || !previous) {
    throw new Error(`Conflicting Ezra instructions block in "${displayPath(path)}". Review only that block and retry.`);
  }
  const installed = bytes.subarray(from, end + blockEnd.length);
  if (!installed.equals(block) && hash(installed) !== previous) {
    throw new Error(`Conflicting Ezra instructions block in "${displayPath(path)}". Review only that block and retry.`);
  }
  return Buffer.concat([bytes.subarray(0, from), block, bytes.subarray(end + blockEnd.length)]);
}

/** @param {string} root @param {string} file */
function inside(root, file) {
  const path = relative(root, file);
  return path !== '' && path !== '..' && !path.startsWith(`..${sep}`) && !isAbsolute(path);
}

/** @param {string} root @param {Set<string>} [visited] @returns {Iterable<string>} */
function* skillFiles(root, visited = new Set()) {
  if (!statSync(root, { throwIfNoEntry: false })?.isDirectory()) return;
  const location = realpathSync(root);
  if (visited.has(location)) return;
  visited.add(location);
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const path = join(root, entry.name);
    if (entry.name === 'SKILL.md' && statSync(path, { throwIfNoEntry: false })?.isFile()) yield path;
    if (entry.isDirectory() || entry.isSymbolicLink()) yield* skillFiles(path, visited);
  }
}

/**
 * @param {Iterable<string>} candidates
 * @param {Set<string>} expectedNames
 * @param {ReadonlyMap<string,string>} previous
 * @param {(path: string, bytes: Buffer) => boolean} canAdopt
 * @param {(path: string, bytes: Buffer) => unknown} getName
 */
function rejectNameCollisions(candidates, expectedNames, previous, canAdopt, getName) {
  for (const path of candidates) {
    if (previous.has(path)) continue;
    const bytes = readFileSync(path);
    if (canAdopt(path, bytes)) continue;
    let name;
    try {
      name = getName(path, bytes);
    } catch {
      continue; // An invalid skill or role declaration cannot shadow a valid name.
    }
    if (typeof name === 'string' && expectedNames.has(pathKey(name.trim()))) {
      throw new Error(`Name "${displayPath(name)}" conflicts with "${displayPath(path)}".`);
    }
  }
}

/** @typedef {{ path: string, before: Buffer | undefined, after: Buffer | undefined, verifyBeforeWrite?: () => void }} Change */
/** @typedef {{ path: string, action: 'adopt' | 'create' | 'update' | 'delete' }} SetupAction */

/** @param {string} root @param {Change} change */
function applyChange(root, { path, before, after, verifyBeforeWrite }) {
  if (!same(currentFile(root, path), before)) throw new Error('File changed during setup.');
  if (!after) {
    unlinkSync(path);
    return;
  }
  mkdirSync(dirname(path), { recursive: true });
  const temporary = join(dirname(path), `.ezra-${randomUUID()}.tmp`);
  verifyPath(root, temporary);
  const descriptor = openSync(temporary, 'wx');
  try {
    try {
      writeFileSync(descriptor, after);
    } finally {
      closeSync(descriptor);
    }
    if (before) chmodSync(temporary, statSync(path).mode & 0o777);
    if (!same(currentFile(root, path), before)) throw new Error('File changed during setup.');
    verifyBeforeWrite?.();
    if (before) renameSync(temporary, path);
    else linkSync(temporary, path); // Exclusive publication of a complete, newly created file.
  } finally {
    rmSync(temporary, { force: true });
  }
}

/**
 * @param {{userHome: string, codexHome: string, dryRun?: boolean, force?: boolean}} options
 * @returns {SetupAction[]}
 */
export function setup({ userHome, codexHome, dryRun = false, force = false }) {
  userHome = canonicalDirectory(userHome);
  codexHome = canonicalDirectory(codexHome);
  // Prefer the more specific root when the selected profile and user home overlap.
  const profileInsideHome = inside(userHome, codexHome);
  const primaryRoot = profileInsideHome ? codexHome : userHome;
  const secondaryRoot = profileInsideHome ? userHome : codexHome;
  /** @param {string} path */
  const rootFor = (path) => (inside(primaryRoot, path) ? primaryRoot : secondaryRoot);
  /** @param {string} path */
  const readCurrent = (path) => currentFile(rootFor(path), path);

  const ownerPath = join(userHome, '.agents/.ezra-owner.json');
  const owner = readCurrent(ownerPath);
  const ownership = owner ?? Buffer.from(JSON.stringify({ codexHome }) + '\n');
  if (owner) {
    const assigned = jsonObject(ownerPath, owner)['codexHome'];
    if (typeof assigned !== 'string' || !isAbsolute(assigned))
      throw new Error(`Invalid profile owner in "${displayPath(ownerPath)}".`);
    if (assigned !== codexHome) {
      throw new Error(
        `Ezra is already installed for Codex profile "${displayPath(assigned)}". Owner file: "${displayPath(ownerPath)}".`,
      );
    }
  }

  const resources = resolvePackageResources();
  const files = buildSetupFiles(resources, { userHome, codexHome });
  const skills = join(userHome, '.agents/skills');
  const agents = join(codexHome, 'agents');
  const docs = join(codexHome, 'ezra', docsDirectory);
  const manifestPath = join(codexHome, 'ezra/manifest.json');
  const beforeManifest = readCurrent(manifestPath);
  if (beforeManifest && !owner)
    throw new Error(`Missing profile owner file "${displayPath(ownerPath)}" for "${displayPath(manifestPath)}".`);
  const previous = manifestData(
    manifestPath,
    beforeManifest,
    (file) =>
      isAbsolute(file) &&
      join(file) === file &&
      ((inside(skills, file) && /^ezra-[a-z\d-]+\//.test(relativeFile(skills, file))) ||
        (inside(agents, file) && /^ezra-[a-z\d-]+\.toml$/.test(relativeFile(agents, file))) ||
        (inside(docs, file) && file.endsWith('.md'))),
  );

  /** @param {string} path @param {Buffer} bytes */
  const canAdopt = (path, bytes) => force && same(bytes, files.get(path));
  const nameCandidates = [...files.keys()];
  const skillNames = new Set(
    nameCandidates
      .filter((file) => inside(skills, file) && basename(file) === 'SKILL.md')
      .map((file) => pathKey(basename(dirname(file)))),
  );
  const agentNames = new Set(
    nameCandidates.filter((file) => inside(agents, file)).map((file) => pathKey(basename(file, '.toml'))),
  );
  for (const skillRoot of [skills, join(codexHome, 'skills')]) {
    rejectNameCollisions(
      skillFiles(skillRoot),
      skillNames,
      previous.files,
      canAdopt,
      (path, bytes) => frontmatter(bytes.toString('utf8'), path)['name'],
    );
  }
  if (statSync(agents, { throwIfNoEntry: false })?.isDirectory()) {
    const definitions = readdirSync(agents, { withFileTypes: true })
      .filter((entry) => !entry.isDirectory() && entry.name.endsWith('.toml'))
      .map((entry) => join(agents, entry.name))
      .filter((path) => statSync(path, { throwIfNoEntry: false })?.isFile());
    rejectNameCollisions(
      definitions,
      agentNames,
      previous.files,
      canAdopt,
      (path, bytes) => agentFields(path, bytes)['name'],
    );
  }

  const override = join(codexHome, 'AGENTS.override.md');
  if (readCurrent(override)?.toString('utf8').trim())
    throw new Error(`Active Codex override "${displayPath(override)}" prevents loading Ezra instructions.`);
  const instructions = join(codexHome, 'AGENTS.md');
  const beforeInstructions = readCurrent(instructions);
  /** @type {Change[]} */
  const changes = [];
  /** @type {Map<string, Buffer>} */
  const adopted = new Map();
  if (!owner) changes.push({ path: ownerPath, before: undefined, after: ownership });
  for (const path of new Set([...files.keys(), ...previous.files.keys()])) {
    const before = readCurrent(path);
    const after = files.get(path);
    const digest = previous.files.get(path);
    if (before && !digest && canAdopt(path, before)) {
      adopted.set(path, before);
      continue;
    }
    if (before && (!digest || (!same(before, after) && hash(before) !== digest))) {
      throw new Error(
        `Existing or modified file "${displayPath(path)}" conflicts with setup. Preserve any personal changes and retry.`,
      );
    }
    if (!same(before, after)) changes.push({ path, before, after });
  }

  const nextInstructions = instructionsFile(instructions, beforeInstructions, previous.instructions);
  if (!same(beforeInstructions, nextInstructions))
    changes.push({ path: instructions, before: beforeInstructions, after: nextInstructions });
  const manifest = Buffer.from(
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
  if (!same(beforeManifest, manifest)) {
    changes.push({
      path: manifestPath,
      before: beforeManifest,
      after: manifest,
      verifyBeforeWrite() {
        for (const [path, bytes] of adopted) {
          if (!same(readCurrent(path), bytes)) throw new Error(`Resource "${displayPath(path)}" changed during setup.`);
        }
      },
    });
  }

  if (!dryRun) {
    /** @type {string[]} */
    const applied = [];
    for (const change of changes) {
      try {
        if (change.path !== ownerPath && !same(readCurrent(ownerPath), ownership))
          throw new Error('Profile owner changed during setup.');
        applyChange(rootFor(change.path), change);
        applied.push(displayPath(change.path));
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        const report = applied.length ? `Already applied:\n${applied.join('\n')}` : 'No file changes completed.';
        throw new Error(
          `Setup stopped at "${displayPath(change.path)}": ${reason}\n${report}\nFix the error and retry 'ezra-ai setup'.`,
          { cause: error },
        );
      }
    }
  }
  /** @type {SetupAction[]} */
  const actions = Array.from(adopted.keys(), (path) => ({ path, action: 'adopt' }));
  for (const { path, before, after } of changes) {
    actions.push({ path, action: !before ? 'create' : after ? 'update' : 'delete' });
  }
  return actions;
}
