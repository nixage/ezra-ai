import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRepository, snapshot } from '../../testing/repository.mjs';
import { planSync } from './plan.mjs';
import { applySync } from './apply.mjs';

let repo: ReturnType<typeof createRepository>;
beforeEach(() => {
  repo = createRepository({}, join(import.meta.dirname, '../../resources'));
  expect(repo.run('setup').status).toBe(0);
});
afterEach(() => repo.cleanup());

it.each(['owner', 'manifest', 'instructions', 'last resource', 'unchanged resource', 'override'])(
  'rejects a changed %s before touching any file',
  (kind) => {
    const { userHome, codexHome } = repo;
    const first = join(userHome, '.agents/skills/ezra-analyze/SKILL.md');
    const last = join(codexHome, 'ezra/docs/readme.md');
    writeFileSync(first, 'first edit');
    writeFileSync(last, 'last edit');
    const plan = planSync({ mode: 'reinstall', userHome, codexHome });
    expect(plan.changes.map((c) => c.path)).toEqual([first, last]);
    const targets: Record<string, string> = {
      owner: join(userHome, '.agents/.ezra-owner.json'),
      manifest: join(codexHome, 'ezra/manifest.json'),
      instructions: join(codexHome, 'AGENTS.md'),
      'last resource': last,
      'unchanged resource': join(codexHome, 'agents/ezra-architect.toml'),
      override: join(codexHome, 'AGENTS.override.md'),
    };
    const changed = targets[kind]!;
    if (kind === 'override') writeFileSync(changed, 'override');
    else writeFileSync(changed, Buffer.concat([readFileSync(changed), Buffer.from(' ')]));
    const intervening = snapshot(userHome);
    expect(() => applySync(plan)).toThrow(changed);
    expect(snapshot(userHome)).toEqual(intervening);
  },
);

it('checks final bytes even if the manifest did not need updating', () => {
  const { userHome, codexHome } = repo;
  const skill = join(userHome, '.agents/skills/ezra-analyze/SKILL.md');
  const agent = join(codexHome, 'agents/ezra-architect.toml');
  writeFileSync(skill, 'local');
  const plan = planSync({ mode: 'reinstall', userHome, codexHome });
  expect(plan.changes.map((c) => c.path)).toEqual([skill]);
  const rootFor = plan.rootFor;
  plan.rootFor = (path) => {
    writeFileSync(agent, 'intervening edit');
    return rootFor(path);
  };
  expect(() => applySync(plan)).toThrow(agent);
  expect(readFileSync(agent, 'utf8')).toBe('intervening edit');
  expect(readFileSync(skill, 'utf8')).toContain('name: ezra-analyze');
});
