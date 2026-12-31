import { globSync, readFileSync } from 'node:fs';
import { basename, dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import { marked } from 'marked';
import { parse } from 'smol-toml';

import { buildSetupFiles, mapResources } from '../bin/project/resources.mjs';
import { frontmatter } from './frontmatter.mjs';

const resources = join(import.meta.dirname, '../resources');
const skills = globSync('*/*/skills/*/SKILL.md', { cwd: resources });
const agents = globSync('*/*/agents/*.toml', { cwd: resources });
const userHome = resolve('example user');
const codexHome = resolve('example Codex profile');
const skillsRoot = join(userHome, '.agents', 'skills');
const agentsRoot = join(codexHome, 'agents');
const docsRoot = join(codexHome, 'ezra', 'docs');

function skillLinks(file: string, content: string) {
  const links = new Set<string>();
  void marked.walkTokens(marked.lexer(content), (token) => {
    if (token.type !== 'link' || typeof token.href !== 'string') return;
    const target = token.href.split(/[?#]/)[0];
    if (!target || target.startsWith('//')) return;
    if (target.startsWith('file:')) links.add(fileURLToPath(target));
    else if (!/^[a-z][a-z\d+.-]*:/i.test(target)) links.add(resolve(dirname(file), decodeURIComponent(target)));
  });
  return links;
}

it('ships the required Foundation skills and prefixes all packaged skill names with ezra-', () => {
  const names = skills.map((path) => basename(dirname(path)));
  const foundation = skills.filter((path) => path.split(sep)[0] === 'foundation');
  const { managedSkills } = mapResources([], resources);

  expect(foundation.map((path) => basename(dirname(path)))).toEqual(
    expect.arrayContaining([
      'ezra-analyze',
      'ezra-brainstorming',
      'ezra-writing-plans',
      'ezra-review-plan',
      'ezra-code-review',
      'ezra-executing-plans',
      'ezra-create-test',
      'ezra-create-legacy-test',
      'ezra-review-test',
      'ezra-diagnose-flaky-tests',
      'ezra-mutation-testing',
    ]),
  );
  expect(names.filter((name) => !name.startsWith('ezra-'))).toEqual([]);
  expect(managedSkills).toEqual(new Set(names));
  for (const path of skills) {
    expect(frontmatter(readFileSync(join(resources, path)))).toMatchObject({ name: basename(dirname(path)) });
  }
});

it('maps each Foundation role to one Codex agent with the matching name', () => {
  const files = buildSetupFiles(resources, { userHome, codexHome });

  expect(agents.filter((path) => !basename(path).startsWith('ezra-'))).toEqual([]);
  for (const name of ['ezra-architect', 'ezra-critic', 'ezra-code-reviewer', 'ezra-test-engineer']) {
    const definitions = agents.filter(
      (path) => path.split(sep)[0] === 'foundation' && basename(path) === `${name}.toml`,
    );
    const installed = files.get(join(agentsRoot, `${name}.toml`));
    expect(definitions).toHaveLength(1);
    expect(installed).toEqual(readFileSync(join(resources, definitions[0]!)));
    expect(parse(String(installed))).toMatchObject({ name });
  }
});

it('shares the installed test engineer only between test creation and test review', () => {
  const files = buildSetupFiles(resources, { userHome, codexHome });
  const engineer = join(agentsRoot, 'ezra-test-engineer.toml');

  const callers = [...files]
    .filter(([file, content]) => basename(file) === 'SKILL.md' && skillLinks(file, String(content)).has(engineer))
    .map(([file]) => file)
    .sort();

  expect(callers).toEqual([
    join(skillsRoot, 'ezra-create-test', 'SKILL.md'),
    join(skillsRoot, 'ezra-review-test', 'SKILL.md'),
  ]);
});

it('connects installed analysis, review and planning resources across a separate Codex profile', () => {
  const files = buildSetupFiles(resources, { userHome, codexHome });
  const index = join(docsRoot, 'readme.md');
  const workflow = join(docsRoot, 'foundation', 'design', 'workflow.md');
  const reviewPlan = join(skillsRoot, 'ezra-review-plan', 'SKILL.md');
  const template = join(skillsRoot, 'ezra-writing-plans', 'assets', 'plan.md');
  const resolver = join(skillsRoot, 'ezra-writing-plans', 'scripts', 'resolve-plan-directory.mjs');
  const executor = join(skillsRoot, 'ezra-executing-plans', 'SKILL.md');
  const validator = join(skillsRoot, 'ezra-executing-plans', 'scripts', 'validate-plan.mjs');
  const brainstorming = join(skillsRoot, 'ezra-brainstorming', 'SKILL.md');
  const brainstormTemplate = join(skillsRoot, 'ezra-brainstorming', 'assets', 'brainstorm.md');
  const writer = join(skillsRoot, 'ezra-writing-plans', 'SKILL.md');
  const brainstormResolver = join(skillsRoot, 'ezra-brainstorming', 'scripts', 'resolve-brainstorm-directory.mjs');
  const brainstormValidator = join(skillsRoot, 'ezra-brainstorming', 'scripts', 'validate-brainstorm.mjs');
  const links = (file: string) => skillLinks(file, String(files.get(file)));
  const roleLinks = (skill: string) =>
    [...links(join(skillsRoot, skill, 'SKILL.md'))].filter((path) => dirname(path) === agentsRoot).sort();

  expect(roleLinks('ezra-analyze')).toEqual(
    ['ezra-architect', 'ezra-critic'].map((name) => join(agentsRoot, `${name}.toml`)),
  );
  expect(roleLinks('ezra-review-plan')).toEqual(
    ['ezra-architect', 'ezra-critic'].map((name) => join(agentsRoot, `${name}.toml`)),
  );
  expect(roleLinks('ezra-code-review')).toEqual(
    ['ezra-architect', 'ezra-code-reviewer'].map((name) => join(agentsRoot, `${name}.toml`)),
  );
  expect(links(index)).toContain(workflow);
  expect(links(workflow)).toContain(reviewPlan);
  expect(links(workflow)).toContain(executor);
  expect(links(executor)).toContain(workflow);
  expect(links(executor)).toContain(resolver);
  expect(links(executor)).toContain(validator);
  expect(links(reviewPlan)).toContain(template);
  expect(links(reviewPlan)).toContain(resolver);
  expect(frontmatter(files.get(template))).toMatchObject({ status: 'draft', brainstorm: 'replace-with-task-slug' });
  expect(links(executor)).toContain(brainstormValidator);
  expect(links(reviewPlan)).toContain(brainstormValidator);
  expect(links(brainstorming)).toContain(brainstormTemplate);
  expect(links(brainstorming)).toContain(brainstormResolver);
  expect(links(brainstorming)).toContain(brainstormValidator);
  expect([...links(brainstorming)].filter((path) => path.startsWith(dirname(writer) + sep))).toEqual([]);
  expect(links(writer)).toContain(resolver);
  expect(links(writer)).toContain(brainstormValidator);
  expect(frontmatter(files.get(brainstormTemplate))).toMatchObject({
    project: 'replace-with-project-key',
    task: 'replace-with-task-slug',
    clarity: 0,
    goal_confirmed: false,
    behavior_confirmed: false,
    scope_confirmed: false,
    constraints_confirmed: false,
    success_criteria_confirmed: false,
    open_material_decisions: 0,
    design_confirmed: false,
  });

  const missing = [...files].flatMap(([file, content]) =>
    file.endsWith('.md') ? [...skillLinks(file, String(content))].filter((destination) => !files.has(destination)) : [],
  );
  expect(missing).toEqual([]);
});
