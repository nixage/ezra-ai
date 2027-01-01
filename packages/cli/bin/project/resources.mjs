import { lstatSync, readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join, posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { validateAgent } from '../content/agent.mjs';
import { relocateLinks } from '../content/links.mjs';
import { documentRow, frontmatter, renderTemplate } from '../content/markdown.mjs';
import { assertRelativePath, codex, displayPath, docsDirectory, globalIndex, moduleIds, pathKey } from './paths.mjs';

export function resolvePackageResources() {
  return fileURLToPath(new URL('../../resources', import.meta.url));
}

export class ResourceSymlinkError extends Error {
  /** @param {string} path */
  constructor(path) {
    super(
      `Unexpected symbolic link in package resources at "${displayPath(path)}". Restore the CLI package and retry.`,
    );
  }
}

/** @param {string} root */
function installedModules(root) {
  if (lstatSync(root).isSymbolicLink()) throw new ResourceSymlinkError(root);
  const modules = [];
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    if (!moduleIds.includes(entry.name)) continue;
    if (entry.isSymbolicLink()) throw new ResourceSymlinkError(join(root, entry.name));
    if (entry.isDirectory()) modules.push(entry.name);
  }
  return modules;
}

/**
 * @param {string} directory
 * @returns {string[]}
 */
function listFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isSymbolicLink()) throw new ResourceSymlinkError(path);
    if (entry.isDirectory()) return listFiles(path).map((file) => `${entry.name}/${file}`);
    return entry.isFile() ? [entry.name] : [];
  });
}

/** @param {string} id @param {string} path */
function moduleTarget(id, path) {
  const [topic, section, name, ...nested] = path.split('/');
  if (!topic || !name || (id === 'foundation' && topic === 'templates')) return;
  if (section === 'knowledge' && path.endsWith('.md')) {
    return { target: [docsDirectory, id, topic, name, ...nested].join('/') };
  }
  if (section === 'agents' && !nested.length && name.endsWith('.toml')) {
    return { target: `${codex.agents}/${name}` };
  }
  if (section !== 'skills' || !nested.length) return;
  return { target: [codex.skills, name, ...nested].join('/'), skill: name, topic };
}

export function availableModules(resourcesRoot = resolvePackageResources()) {
  return installedModules(resourcesRoot)
    .filter((id) => id !== 'foundation' && listFiles(join(resourcesRoot, id)).some((path) => moduleTarget(id, path)))
    .sort();
}

/**
 * @param {Map<string, string>} mappings
 * @param {string} target
 * @param {string} source
 */
function register(mappings, target, source) {
  const previous = mappings.get(target);
  if (previous && previous !== source) {
    throw new Error(`Target "${target}" has two sources, "${previous}" and "${source}".`);
  }
  mappings.set(target, source);
}

/**
 * Map repository-relative targets and template names to absolute package paths.
 * @param {readonly string[]} modules
 */
export function mapResources(modules, resourcesRoot = resolvePackageResources()) {
  const installed = installedModules(resourcesRoot);

  if (modules.includes('foundation')) {
    throw new Error('The foundation module is always included. Remove it from modules.');
  }

  /** @type {Map<string, string>} */
  const files = new Map();
  /** @type {Map<string, string>} */
  const templates = new Map();
  /** @type {Map<string, string>} */
  const skillDirectories = new Map();

  const selected = [...new Set(modules)].sort();
  for (const id of ['foundation', ...selected]) {
    if (!installed.includes(id)) {
      throw new Error(`Module "${id}" is not available in the bundled Ezra resources.`);
    }

    const previousSize = files.size;
    const directory = resolve(resourcesRoot, id);
    for (const path of listFiles(directory).sort()) {
      assertRelativePath(`${id}/${path}`);
      const source = join(directory, path);
      if (id === 'foundation' && path.startsWith('templates/')) {
        const [, template, nested] = path.split('/');
        if (template?.endsWith('.hbs') && !nested) templates.set(template, source);
        continue;
      }

      const file = moduleTarget(id, path);
      if (!file) continue;
      register(files, file.target, source);
      if (file.skill) {
        const target = `${codex.skills}/${file.skill}`;
        register(skillDirectories, pathKey(target), join(directory, file.topic, 'skills', file.skill));
      }
    }

    if (id !== 'foundation' && files.size === previousSize) {
      throw new Error(`Module "${id}" contains no documents, skills or agents.`);
    }
  }

  const managedSkills = new Set([...skillDirectories.values()].map((directory) => basename(directory)));
  return { files, templates, managedSkills };
}

/** @param {string} name */
const heading = (name) => (name === 'typescript' ? 'TypeScript' : name.slice(0, 1).toUpperCase() + name.slice(1));

/**
 * Map package resources to complete file contents for the selected Codex installation.
 * @param {string} resourcesRoot
 * @param {{userHome: string, codexHome: string}} homes
 */
export function buildSetupFiles(resourcesRoot, { userHome, codexHome }) {
  const { files, templates } = mapResources(availableModules(resourcesRoot), resourcesRoot);
  /** @type {Map<string, string>} */
  const targets = new Map();
  /** @type {Set<string>} */
  const targetKeys = new Set();
  for (const key of [...files.keys(), globalIndex]) {
    const target = key.startsWith(`${codex.skills}/`)
      ? join(userHome, key)
      : key.startsWith(`${codex.agents}/`)
        ? join(codexHome, key.slice('.codex/'.length))
        : join(codexHome, 'ezra', key);
    const identity = pathKey(target);
    if (targetKeys.has(identity)) throw new Error(`Duplicate installation file "${target}".`);
    targetKeys.add(identity);
    targets.set(key, target);
  }

  /** @type {Map<string, Buffer>} */
  const expected = new Map();
  /** @type {Map<string, Map<string, ReturnType<typeof documentRow>[]>>} */
  const index = new Map();
  for (const [key, source] of files) {
    const target = targets.get(key);
    if (!target) throw new Error(`Missing installation target for "${key}".`);
    let bytes = readFileSync(source);
    if (key.startsWith(`${codex.agents}/`)) validateAgent(key, bytes);
    if (key.endsWith('.md')) {
      const markdown = bytes.toString('utf8').replaceAll('\r\n', '\n');
      if (key.startsWith(`${docsDirectory}/`)) {
        const [, module = '', topic = ''] = key.split('/');
        const topics = index.get(module) ?? new Map();
        const rows = topics.get(topic) ?? [];
        rows.push(documentRow(key, markdown, posix.relative(posix.dirname(globalIndex), key)));
        topics.set(topic, rows);
        index.set(module, topics);
      }
      if (key.endsWith('/SKILL.md')) {
        const name = basename(dirname(key));
        const fields = frontmatter(markdown, key);
        if (
          fields['name'] !== name ||
          !name.startsWith('ezra-') ||
          typeof fields['description'] !== 'string' ||
          !fields['description'].trim()
        ) {
          throw new Error(`Expected skill "${name}" to have an Ezra name and description in "${key}".`);
        }
      }
      bytes = Buffer.from(relocateLinks(key, markdown, targets));
    }
    expected.set(target, bytes);
  }

  const modules = [...index].map(([module, topics]) => ({
    name: heading(module),
    topics: [...topics].map(([topic, documents]) => ({ name: heading(topic), documents })),
  }));
  const indexTarget = join(codexHome, 'ezra', globalIndex);
  expected.set(
    indexTarget,
    Buffer.from(renderTemplate(templates, 'global-index.md.hbs', { modules }).trimEnd() + '\n'),
  );
  return expected;
}
