import { lstatSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, sep } from 'node:path';

import { defaultCodexHome, resolveBrainstormDirectory } from './resolve-brainstorm-directory.mjs';

const required = [
  'problem',
  'goal',
  'current_behavior',
  'expected_behavior',
  'scope',
  'exclusions',
  'constraints',
  'approach',
  'success_criteria',
];
const conditional = [
  'architecture',
  'ownership',
  'public_contracts',
  'compatibility',
  'dependencies',
  'data_model',
  'migration',
  'failure_behavior',
  'edge_cases',
  'security',
  'performance',
  'concurrency',
  'ux',
  'testing_strategy',
  'rollout_and_rollback',
];
const requiredFields = [
  'project',
  'task',
  'schema_version',
  'open_material_decisions',
  'design_confirmed',
  ...[...required, ...conditional].map((name) => `criterion_${name}`),
];
const statuses = ['unknown', 'assumed', 'confirmed', 'delegated', 'not-applicable'];
const extraCriterion = /^criterion_extra_[a-z][a-z0-9]*(?:_[a-z0-9]+)*$/;

// Stay usable with Node alone. Allow one plain scalar per top-level key.
const field = /^([a-z][a-z0-9_]*)[ \t]*:[ \t]+([\w.-]+)(?:[ \t]+#.*)?[ \t]*$/;
const frontmatter = /^\uFEFF?---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/;

/** @param {string} content */
function readMetadata(content) {
  const header = frontmatter.exec(content)?.[1];
  if (header === undefined) {
    throw new Error('Missing or incomplete brainstorm frontmatter. Start the document with the brainstorm template.');
  }
  if (/^clarity[ \t]*:/m.test(header)) {
    throw new Error('Legacy brainstorm already occupies this slug. Leave it unchanged and choose a different slug.');
  }

  /** @type {Map<string, string>} */
  const metadata = new Map();
  for (const line of header.split(/\r?\n/)) {
    if (!line.trim() || line.trimStart().startsWith('#')) continue;
    const [, key, value] = field.exec(line) ?? [];
    if (!key || value === undefined || (!requiredFields.includes(key) && !extraCriterion.test(key))) {
      throw new Error('Invalid brainstorm frontmatter. Use the template fields with one plain value per line.');
    }
    if (metadata.has(key)) throw new Error(`Duplicate brainstorm frontmatter field "${key}".`);
    if (key.startsWith('criterion_')) {
      if (!statuses.includes(value)) throw new Error(`Unknown status for "${key}".`);
      if (value === 'not-applicable' && required.includes(key.slice('criterion_'.length))) {
        throw new Error(`Required criterion "${key}" cannot be not-applicable.`);
      }
    }
    metadata.set(key, value);
  }

  for (const key of requiredFields) {
    if (!metadata.has(key)) throw new Error(`Missing brainstorm frontmatter field "${key}".`);
  }
  if (metadata.get('schema_version') !== '2') throw new Error('Expected brainstorm schema_version: 2.');
  if (!/^(?:0|[1-9]\d*)$/.test(metadata.get('open_material_decisions') ?? '')) {
    throw new Error('Expected open_material_decisions to be a nonnegative integer.');
  }
  if (!['true', 'false'].includes(metadata.get('design_confirmed') ?? '')) {
    throw new Error('Expected true or false for brainstorm field "design_confirmed".');
  }
  return metadata;
}

/** @param {string} content */
function* visibleLines(content) {
  /** @type {RegExp | undefined} */
  let fence;
  let inComment = false;
  for (const line of content.replace(frontmatter, '').split(/\r?\n/)) {
    if (fence) {
      if (fence.test(line)) fence = undefined;
      continue;
    }
    const marker = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1];
    if (!inComment && marker) {
      fence = new RegExp(`^ {0,3}${marker[0]}{${marker.length},}\\s*$`);
      continue;
    }

    // A comment can span lines or cover only part of an evidence value.
    let visible = '';
    let offset = 0;
    while (offset < line.length) {
      const delimiter = inComment ? '-->' : '<!--';
      const index = line.indexOf(delimiter, offset);
      if (!inComment) visible += line.slice(offset, index === -1 ? line.length : index);
      if (index === -1) break;
      inComment = !inComment;
      offset = index + delimiter.length;
    }
    yield visible;
  }
}

/** @param {string} content */
function readEvidence(content) {
  /** @type {Map<string, Set<string>>} */
  const sections = new Map();
  /** @type {Set<string> | undefined} */
  let section;
  for (const line of visibleLines(content)) {
    if (/^ {0,3}#{1,2}(?:[ \t]|$)/.test(line)) {
      section = undefined;
      const key = /^ {0,3}##[ \t]+(criterion_\w+)(?:[ \t]+#+)?[ \t]*$/.exec(line)?.[1];
      if (key) {
        if (sections.has(key)) throw new Error(`Duplicate section for "${key}".`);
        section = new Set();
        sections.set(key, section);
      }
    }
    const label = /^(Source|Delegation|Choice|Reason):[ \t]+\S/.exec(line)?.[1];
    if (label) section?.add(label);
  }
  return sections;
}

/**
 * @param {Map<string, string>} metadata
 * @param {boolean} contextOnly
 * @param {string} content
 */
function assertReady(metadata, contextOnly, content) {
  if (contextOnly) return;
  const sections = readEvidence(content);
  for (const key of sections.keys()) {
    if (!metadata.has(key)) throw new Error(`Missing status for "${key}".`);
  }
  for (const [key, status] of metadata) {
    if (!key.startsWith('criterion_')) continue;
    if (status === 'unknown' || status === 'assumed') throw new Error(`Resolve "${key}" (${status}) before planning.`);
    const labels = status === 'confirmed' ? ['Source'] : status === 'delegated' ? ['Delegation', 'Choice'] : ['Reason'];
    for (const label of labels) {
      if (!sections.get(key)?.has(label)) throw new Error(`Missing ${label} for "${key}".`);
    }
  }
  const openDecisions = metadata.get('open_material_decisions');
  if (openDecisions !== '0')
    throw new Error(`Resolve the ${openDecisions} open material decisions before writing a plan.`);
  if (metadata.get('design_confirmed') !== 'true')
    throw new Error('Get the developer’s confirmation of the brainstorm before writing a plan.');
}

// Only the storage root may be redirected. Check parents even when the record is absent.
/** @param {string} directory @param {string} file */
function findRecord(directory, file) {
  const root = dirname(directory);
  const ezra = dirname(root);
  if (!lstatSync(root, { throwIfNoEntry: false })) {
    // A dangling ancestor can also make the root look absent.
    let parent = ezra;
    while (parent !== dirname(parent) && !lstatSync(parent, { throwIfNoEntry: false })) parent = dirname(parent);
    if (!statSync(parent).isDirectory()) throw new Error(`Expected a profile directory at "${parent}".`);
    return;
  }
  const storage = realpathSync(root);
  if (!statSync(storage).isDirectory()) throw new Error(`Expected a brainstorm directory at "${root}".`);

  const expected = join(storage, basename(directory));
  const plans = join(ezra, 'plans');
  // Follow the optional plans link. A missing target cannot contain the discussion.
  if (statSync(plans, { throwIfNoEntry: false })) {
    const child = relative(realpathSync(plans), expected);
    if (child !== '..' && !child.startsWith(`..${sep}`) && !isAbsolute(child)) {
      throw new Error('The brainstorm directory must be outside the plans tree.');
    }
  }

  const project = lstatSync(directory, { throwIfNoEntry: false });
  if (!project) return;
  if (!project.isDirectory() || realpathSync(directory) !== expected) {
    throw new Error(`Expected a regular project directory at "${directory}".`);
  }
  const record = lstatSync(file, { throwIfNoEntry: false });
  if (!record) return;
  const canonical = join(expected, basename(file));
  if (!record.isFile() || record.nlink !== 1 || realpathSync(file) !== canonical) {
    throw new Error(`Expected a regular brainstorm file for this checkout at "${file}".`);
  }
  return canonical;
}

try {
  const [task, mode, extra] = process.argv.slice(2);
  const contextOnly = mode === '--context';
  if (
    !task ||
    !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(task) ||
    (mode !== undefined && !contextOnly) ||
    extra !== undefined
  ) {
    throw new Error('Usage: node validate-brainstorm.mjs <task-slug> [--context] (for example, em-5142-import)');
  }

  const directory = resolveBrainstormDirectory({ cwd: process.cwd(), codexHome: defaultCodexHome() });
  const project = basename(directory);
  const file = join(directory, `${task}.md`);
  const canonical = findRecord(directory, file);
  if (!canonical) {
    process.exitCode = contextOnly ? 2 : 1;
    throw new Error(`No brainstorm for "${task}" at "${file}". Continue brainstorming first.`);
  }

  const content = readFileSync(canonical, 'utf8');
  const metadata = readMetadata(content);
  if (metadata.get('project') !== project)
    throw new Error(`Brainstorm project must match this checkout ("${project}").`);
  if (metadata.get('task') !== task) throw new Error(`Brainstorm task must match "${task}".`);
  assertReady(metadata, contextOnly, content);
  console.log(canonical);
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode ??= 1;
}
