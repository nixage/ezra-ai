import { readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { basename, dirname, isAbsolute, join } from 'node:path';
import toolkit from '../../package.json' with { type: 'json' };
import { displayPath, docsDirectory, pathKey } from '../project/paths.mjs';
import {
  assertNoPlannedPathAliases,
  canonicalDirectory,
  currentFile,
  inside,
  relativeFile,
  same,
} from './filesystem.mjs';
import { block, installedBlock, instructionsFile } from './instructions.mjs';
import { hash, jsonObject, manifestData, buildManifest } from './manifest.mjs';
import { agentFields } from '../content/agent.mjs';
import { frontmatter } from '../content/markdown.mjs';
import { buildSetupFiles, resolvePackageResources, ResourceSymlinkError } from '../project/resources.mjs';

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

/** @typedef {{ path: string, action: 'adopt' | 'create' | 'update' | 'delete' }} SetupAction */

/** @typedef {ReturnType<typeof planSync>} SyncPlan */
/** @param {{userHome: string, codexHome: string} & ({mode:'setup',force?: boolean}|{mode:'reinstall',force?:never})} options */
export function planSync({ userHome, codexHome, mode, force = false }) {
  const recovering = mode === 'reinstall';
  const requested = { userHome, codexHome };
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
    const assigned = jsonObject(ownerPath, owner, mode)['codexHome'];
    if (typeof assigned !== 'string' || !isAbsolute(assigned))
      throw new Error(`Invalid profile owner in "${displayPath(ownerPath)}".`);
    if (assigned !== codexHome) {
      throw new Error(
        `Ezra is already installed for Codex profile "${displayPath(assigned)}". Owner file: "${displayPath(ownerPath)}".`,
      );
    }
  }

  const skills = join(userHome, '.agents/skills');
  const agents = join(codexHome, 'agents');
  const docs = join(codexHome, 'ezra', docsDirectory);
  const manifestPath = join(codexHome, 'ezra/manifest.json');
  const beforeManifest = readCurrent(manifestPath);
  if (beforeManifest && !owner)
    throw new Error(`Missing profile owner file "${displayPath(ownerPath)}" for "${displayPath(manifestPath)}".`);
  if (recovering && !owner)
    throw new Error('No installation at "' + displayPath(codexHome) + '". Run ezra-ai setup first.');
  /** @param {string} file */
  const owns = (file) =>
    isAbsolute(file) &&
    join(file) === file &&
    ((inside(skills, file) && /^ezra-[a-z\d-]+\//.test(relativeFile(skills, file))) ||
      (inside(agents, file) && /^ezra-[a-z\d-]+\.toml$/.test(relativeFile(agents, file))) ||
      (inside(docs, file) && file.endsWith('.md')));
  const previous = manifestData(manifestPath, beforeManifest, owns, mode);
  const resources = resolvePackageResources();
  if (recovering) {
    // The JSON module imported at startup stays cached while the user reviews the preview.
    const packagePath = join(dirname(resources), 'package.json');
    if (jsonObject(packagePath, readFileSync(packagePath), mode)['version'] !== toolkit.version)
      throw new Error(
        'CLI version changed at "' + displayPath(packagePath) + '". Restart the CLI and review the preview.',
      );
  }
  let files;
  try {
    files = buildSetupFiles(resources, { userHome, codexHome });
  } catch (error) {
    if (!recovering || error instanceof ResourceSymlinkError) throw error;
    throw new Error(
      'Invalid bundled resources at "' + displayPath(resources) + '". Restore the CLI package and retry.',
      { cause: error },
    );
  }
  const paths = new Set([...files.keys(), ...previous.files.keys()]);
  const instructions = join(codexHome, 'AGENTS.md');
  const override = join(codexHome, 'AGENTS.override.md');
  if (recovering) {
    assertNoPlannedPathAliases([...paths, instructions, manifestPath]);
    for (const path of files.keys()) {
      if (!owns(path))
        throw new Error(
          `Invalid installed file "${displayPath(path)}" from bundled resources. Restore the CLI package and retry.`,
        );
      if (!inside(skills, path)) continue;
      const skill = join(skills, relativeFile(skills, path).split('/')[0] ?? '', 'SKILL.md');
      if (!files.has(skill))
        throw new Error('Missing bundled skill "' + displayPath(skill) + '". Restore the CLI package and retry.');
    }
  }

  /** @param {string} path @param {Buffer} bytes */
  const canAdopt = (path, bytes) => (recovering || force) && same(bytes, files.get(path));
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

  const beforeOverride = readCurrent(override);
  if (beforeOverride?.toString('utf8').trim())
    throw new Error(`Active Codex override "${displayPath(override)}" prevents loading Ezra instructions.`);
  const beforeInstructions = readCurrent(instructions);
  /** @type {import('./apply.mjs').Change[]} */
  const changes = [];
  /** @type {Map<string, Buffer>} */
  const adopted = new Map();
  if (!owner) changes.push({ path: ownerPath, before: undefined, after: ownership });
  /** @type {Set<string>} */
  const restores = new Set();
  /** @type {Map<string, Buffer | undefined>} */
  const snapshot = new Map([
    [ownerPath, owner],
    [manifestPath, beforeManifest],
    [instructions, beforeInstructions],
    [override, beforeOverride],
  ]);
  for (const path of paths) {
    const before = readCurrent(path);
    snapshot.set(path, before);
    const after = files.get(path);
    const digest = previous.files.get(path);
    if (before && !digest && canAdopt(path, before)) {
      adopted.set(path, before);
      continue;
    }
    if (before && (!digest || (!same(before, after) && hash(before) !== digest))) {
      if (recovering) {
        if (!digest || !after)
          throw new Error(
            `Conflicting ${digest ? 'modified obsolete' : 'untracked'} file "${displayPath(path)}". Move it aside and retry.`,
          );
        restores.add(path);
      } else
        throw new Error(
          `Existing or modified file "${displayPath(path)}" conflicts with setup. Preserve any personal changes and retry.`,
        );
    }
    if (!same(before, after)) changes.push({ path, before, after });
  }

  const nextInstructions = instructionsFile(instructions, beforeInstructions, previous.instructions, mode);
  if (recovering && !same(beforeInstructions, nextInstructions)) {
    const found = installedBlock(instructions, beforeInstructions);
    if (found && hash(found.installed) !== previous.instructions) restores.add(instructions);
  }
  if (!same(beforeInstructions, nextInstructions))
    changes.push({ path: instructions, before: beforeInstructions, after: nextInstructions });
  const manifest = buildManifest(files, block);
  if (recovering) manifestData(manifestPath, manifest, owns, mode);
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

  /** @type {(SetupAction | {path:string,action:'restore', losesEdits:true})[]} */
  const actions = Array.from(adopted.keys(), (path) => ({ path, action: 'adopt' }));
  for (const { path, before, after } of changes) {
    if (restores.has(path)) actions.push({ path, action: 'restore', losesEdits: true });
    else actions.push({ path, action: !before ? 'create' : after ? 'update' : 'delete' });
  }

  return {
    version: toolkit.version,
    snapshot,
    files,
    manifestPath,
    manifest,
    beforeManifest,
    adopted,
    mode,
    requested,
    userHome,
    codexHome,
    ownerPath,
    ownership,
    readCurrent,
    rootFor,
    changes,
    actions,
  };
}
