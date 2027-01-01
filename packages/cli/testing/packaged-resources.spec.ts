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
  const workflow = join(docsRoot, 'foundation', 'design', 'plan-workflow.md');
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
  const general = join(docsRoot, 'foundation/general/skill-workflow.md');
  const decisions = join(docsRoot, 'foundation/general/decision-making.md');
  expect(links(index)).toContain(general);
  for (const name of ['analysis-methodology.md', 'risk-assessment.md', 'recommendations.md']) {
    const guide = join(docsRoot, 'foundation/analysis', name);
    expect(files.has(guide)).toBe(true);
    expect(links(index)).toContain(guide);
  }
  expect(links(general)).toContain(workflow);
  expect(links(general)).toContain(decisions);
  for (const path of skills.filter((item) => item.split(sep)[0] === 'foundation')) {
    const installed = join(skillsRoot, basename(dirname(path)), 'SKILL.md');
    expect(links(general)).toContain(installed);
    expect(links(installed)).toContain(general);
  }
  expect(links(brainstorming)).toContain(decisions);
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
    schema_version: 2,
    criterion_goal: 'unknown',
    criterion_success_criteria: 'unknown',
    open_material_decisions: 0,
    design_confirmed: false,
  });

  expect(String(files.get(brainstormTemplate)).match(/^criterion_\w+: unknown$/gm)).toHaveLength(24);

  const missing = [...files].flatMap(([file, content]) =>
    file.endsWith('.md') ? [...skillLinks(file, String(content))].filter((destination) => !files.has(destination)) : [],
  );
  expect(missing).toEqual([]);
});

it('resolves heading links in installed guides and skills, including local fragments', () => {
  const files = buildSetupFiles(resources, { userHome, codexHome });
  const broken: string[] = [];
  for (const [file, content] of files) {
    if (!file.endsWith('.md')) continue;
    void marked.walkTokens(marked.lexer(String(content)), (token) => {
      if (token.type !== 'link' || typeof token.href !== 'string' || !token.href.includes('#')) return;
      const [path, anchor] = token.href.split('#');
      if (!anchor || path?.includes('://')) return;
      const target = path ? resolve(dirname(file), decodeURIComponent(path)) : file;
      const headings = marked.lexer(String(files.get(target))).flatMap((entry) =>
        entry.type === 'heading' && typeof entry.text === 'string'
          ? [
              entry.text
                .toLowerCase()
                .replace(/[^a-z0-9 -]/g, '')
                .replaceAll(' ', '-'),
            ]
          : [],
      );
      if (!headings.includes(anchor)) broken.push(`${file} -> ${token.href}`);
    });
  }
  expect(broken).toEqual([]);
});

it('links each Foundation step to the rule it uses', () => {
  const files = buildSetupFiles(resources, { userHome, codexHome });
  const steps = [
    ['analyze', 'Follow the relevant path', 'analysis/analysis-methodology.md'],
    ['analyze', 'Follow the relevant path', 'analysis/risk-assessment.md'],
    ['analyze', 'Answer in proportion to the question', 'analysis/recommendations.md'],
    ['analyze', 'Follow the relevant path', 'general/decision-making.md#trace-the-source'],
    ['brainstorming', 'Ask and compare', 'design/brainstorming.md#follow-an-answer'],
    ['brainstorming', 'Confirm the design', 'design/design-readiness.md#evidence'],
    ['writing-plans', 'Check brainstorm readiness', 'design/design-readiness.md#evidence'],
    ['review-plan', 'Establish the review scope', 'design/plan-workflow.md#existing-plans'],
    ['executing-plans', 'Check approval', 'design/plan-workflow.md#before-implementation'],
    ['code-review', 'Verify and reconcile', 'testing/fixtures.md#keep-asserted-values-visible'],
    ['create-test', 'Write the tests', 'testing/assertions.md'],
    ['create-legacy-test', 'Capture the baseline', 'testing/fixtures.md'],
    ['review-test', 'Check what the tests prove', 'testing/assertions.md'],
    ['diagnose-flaky-tests', 'Isolate the cause', 'testing/fixtures.md#state-outside-the-fixture'],
    ['mutation-testing', 'Interpret the report', 'testing/test-quality.md#coverage-and-mutation-testing'],
  ] as const;
  for (const [skill, heading, rule] of steps) {
    const file = join(skillsRoot, `ezra-${skill}`, 'SKILL.md');
    const section = String(files.get(file)).split(`\n## ${heading}\n`)[1]?.split('\n## ')[0];
    const targets: string[] = [];
    void marked.walkTokens(marked.lexer(section ?? ''), (token) => {
      if (token.type === 'link' && typeof token.href === 'string')
        targets.push(resolve(dirname(file), decodeURIComponent(token.href)));
    });
    expect(targets).toContain(join(docsRoot, 'foundation', rule));
  }
});
