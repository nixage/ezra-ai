import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';

import {
  defaultCodexHome,
  resolvePlanDirectory,
  resolveProjectRoot,
} from '../../ezra-writing-plans/scripts/resolve-plan-directory.mjs';

// Stay usable without node_modules. Accept flat, single-line fields so a nested
// key or a continuation of a YAML value cannot be mistaken for approval.
const field = /^([\w.-]+)[ \t]*:[ \t]+("[^"\\]*"|'[^']*'|[\p{L}\p{N}_./-][^#]*?)(?:[ \t]+#.*)?[ \t]*$/u;

/** @param {string} content */
function readStatus(content) {
  const [prefix, header, body] = content.replace(/^\uFEFF/, '').split(/^---[ \t]*\r?$/m, 3);
  if (prefix !== '' || header === undefined || body === undefined) {
    throw new Error('Missing or incomplete plan frontmatter.');
  }

  /** @type {Map<string, string>} */
  const fields = new Map();
  for (const line of header.split(/\r?\n/)) {
    if (!line.trim() || line.trimStart().startsWith('#')) continue;
    const [, key, value] = field.exec(line) ?? [];
    if (!key || !value) throw new Error('Invalid plan frontmatter. Use one top-level field per line.');
    if (fields.has(key)) throw new Error(`Duplicate plan frontmatter field "${key}".`);
    fields.set(key, value);
  }

  const status = fields.get('status');
  if (!status) throw new Error('Missing plan status. Treat the plan as a draft.');
  return status.replace(/^(["'])(.*)\1$/, '$2');
}

/** @param {string} directory @param {string} path */
function contains(directory, path) {
  const child = relative(directory, path);
  return child !== '..' && !child.startsWith(`..${sep}`) && !isAbsolute(child);
}

/** @param {string} file @param {string} [confirmedProject] */
function assertPlanProject(file, confirmedProject) {
  const cwd = process.cwd();
  const projectPlans = resolvePlanDirectory({ cwd, codexHome: defaultCodexHome() });
  const plans = dirname(projectPlans);
  const source = resolve(file);
  const canonicalPlans = existsSync(plans) ? realpathSync(plans) : plans;
  const target = realpathSync(file);
  if (contains(plans, source) || contains(canonicalPlans, target)) {
    const inOtherProject = contains(plans, source) && !contains(projectPlans, source);
    const expected = join(canonicalPlans, basename(projectPlans));
    if (inOtherProject || !contains(expected, target)) {
      throw new Error(`The selected plan is outside this checkout's plan directory: "${projectPlans}".`);
    }
    return;
  }

  const checkout = resolveProjectRoot(cwd);
  if (!confirmedProject || realpathSync(confirmedProject) !== checkout) {
    throw new Error(`Confirm the target checkout for the external plan before using --confirm-project "${checkout}".`);
  }
}

try {
  const [file, flag, confirmedProject, extra] = process.argv.slice(2);
  if (!file || (flag !== undefined && (flag !== '--confirm-project' || !confirmedProject || extra !== undefined))) {
    throw new Error('Usage: node validate-plan.mjs <plan-file> [--confirm-project <checkout-root>]');
  }
  if (!statSync(file).isFile()) throw new Error('Expected a plan file.');

  const status = readStatus(readFileSync(file, 'utf8'));
  if (status === 'draft') throw new Error('Plan is a draft. Explicit user approval is required.');
  if (status === 'completed') throw new Error('Plan is already completed.');
  if (status !== 'approved' && status !== 'in-progress') throw new Error('Unknown or invalid plan status.');
  assertPlanProject(file, confirmedProject);
  console.log(status);
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
