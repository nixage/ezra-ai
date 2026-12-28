import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

import { defaultCodexHome, resolvePlanDirectory } from './resolve-plan-directory.mjs';

const clarityFields = [
  'goal_confirmed',
  'behavior_confirmed',
  'scope_confirmed',
  'constraints_confirmed',
  'success_criteria_confirmed',
];
const requiredFields = ['project', 'task', 'clarity', ...clarityFields, 'open_material_decisions', 'design_confirmed'];

// Stay usable with Node alone. Allow one plain scalar per top-level key.
const field = /^([a-z][a-z_]*)[ \t]*:[ \t]+([\w.-]+)(?:[ \t]+#.*)?[ \t]*$/;

/** @param {string} content */
function readMetadata(content) {
  const [prefix, header, body] = content.replace(/^\uFEFF/, '').split(/^---[ \t]*\r?$/m, 3);
  if (prefix !== '' || header === undefined || body === undefined) {
    throw new Error('Missing or incomplete brainstorm frontmatter. Start the document with the brainstorm template.');
  }

  /** @type {Map<string, string>} */
  const metadata = new Map();
  for (const line of header.split(/\r?\n/)) {
    if (!line.trim() || line.trimStart().startsWith('#')) continue;
    const [, key, value] = field.exec(line) ?? [];
    if (!key || value === undefined || !requiredFields.includes(key)) {
      throw new Error('Invalid brainstorm frontmatter. Use the template fields with one plain value per line.');
    }
    if (metadata.has(key)) throw new Error(`Duplicate brainstorm frontmatter field "${key}".`);
    metadata.set(key, value);
  }

  for (const key of requiredFields) {
    if (!metadata.has(key)) throw new Error(`Missing brainstorm frontmatter field "${key}".`);
  }
  return metadata;
}

/**
 * @param {Map<string, string>} metadata
 * @param {string} fieldName
 */
function readBoolean(metadata, fieldName) {
  const value = metadata.get(fieldName);
  if (value !== 'true' && value !== 'false') {
    throw new Error(`Expected true or false for brainstorm field "${fieldName}".`);
  }
  return value === 'true';
}

/** @param {Map<string, string>} metadata */
function assertReady(metadata) {
  const clarity = metadata.get('clarity') ?? '';
  const openDecisions = metadata.get('open_material_decisions') ?? '';
  if (!/^(?:0|[1-9]\d?|100)$/.test(clarity)) {
    throw new Error('Expected brainstorm clarity to be an integer from 0 to 100.');
  }
  if (!/^(?:0|[1-9]\d*)$/.test(openDecisions)) {
    throw new Error('Expected open_material_decisions to be a nonnegative integer.');
  }
  const score = clarityFields.filter((key) => readBoolean(metadata, key)).length * 20;
  const confirmed = readBoolean(metadata, 'design_confirmed');
  if (Number(clarity) !== score) {
    throw new Error(`Brainstorm clarity is ${clarity}%, but the confirmed areas give ${score}%. Update the score.`);
  }
  if (score < 80) throw new Error(`Brainstorm clarity is ${score}%. Reach at least 80% before writing a plan.`);
  if (openDecisions !== '0')
    throw new Error(`Resolve the ${openDecisions} open material decisions before writing a plan.`);
  if (!confirmed) throw new Error('Get the developer’s confirmation of the brainstorm before writing a plan.');
}

try {
  const [task, extra] = process.argv.slice(2);
  if (!task || extra !== undefined || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(task)) {
    throw new Error('Usage: node validate-brainstorm.mjs <task-slug> (for example, em-5142-import)');
  }

  const projectPlans = resolvePlanDirectory({ cwd: process.cwd(), codexHome: defaultCodexHome() });
  const project = basename(projectPlans);
  const filename = `${task}.md`;
  const file = join(projectPlans, 'brainstorms', filename);
  if (!existsSync(file)) throw new Error(`No brainstorm for "${task}" at "${file}". Continue brainstorming first.`);

  const expected = join(realpathSync(dirname(projectPlans)), project, 'brainstorms', filename);
  const canonical = realpathSync(file);
  if (canonical !== expected || !statSync(canonical).isFile()) {
    throw new Error(`Expected a regular brainstorm file for "${task}" in this checkout at "${file}".`);
  }

  const metadata = readMetadata(readFileSync(canonical, 'utf8'));
  if (metadata.get('project') !== project)
    throw new Error(`Brainstorm project must match this checkout ("${project}").`);
  if (metadata.get('task') !== task) throw new Error(`Brainstorm task must match "${task}".`);
  assertReady(metadata);
  console.log(canonical);
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
