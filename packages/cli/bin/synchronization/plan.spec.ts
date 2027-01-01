import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { createRepository, snapshot } from '../../testing/repository.mjs';

let repo: ReturnType<typeof createRepository>;
beforeEach(() => {
  repo = createRepository({}, join(import.meta.dirname, '../../resources'));
});
afterEach(() => repo.cleanup());

function preview() {
  const { userHome, codexHome, packageRoot, runNode } = repo;
  const before = snapshot(userHome);
  const result = runNode(
    '--input-type=module',
    '-e',
    `
 import {planSync} from '${pathToFileURL(join(packageRoot, 'bin/synchronization/plan.mjs')).href}';
 const plan=planSync(${JSON.stringify({ mode: 'reinstall', userHome, codexHome })});
 console.log(JSON.stringify(plan.actions));
 `,
  );
  expect(result.writes).toEqual([]);
  expect(snapshot(userHome)).toEqual(before);
  return result;
}

it('distinguishes restore, create, update, delete and adopt without changing the profile', () => {
  const { run, resourcesRoot, userHome, codexHome } = repo;
  const src = join(resourcesRoot, 'foundation/design/skills/ezra-brainstorming/assets');
  const dst = join(userHome, '.agents/skills/ezra-brainstorming/assets');
  for (const name of ['retired', 'refresh', 'edited', 'missing']) writeFileSync(join(src, name), 'v1');
  expect(run('setup').status).toBe(0);
  rmSync(join(src, 'retired'));
  writeFileSync(join(src, 'refresh'), 'v2');
  writeFileSync(join(dst, 'edited'), 'my work');
  rmSync(join(dst, 'missing'));
  writeFileSync(join(src, 'new'), 'identical');
  writeFileSync(join(dst, 'new'), 'identical');
  const p = preview();
  expect(p.stderr).toBe('');
  const actions = JSON.parse(p.stdout) as { action: string; path: string }[];
  for (const [action, name] of [
    ['delete', 'retired'],
    ['update', 'refresh'],
    ['restore', 'edited'],
    ['create', 'missing'],
    ['adopt', 'new'],
  ] as const) {
    expect(actions).toContainEqual(expect.objectContaining({ action, path: join(dst, name) }));
  }
  expect(actions).toContainEqual({ action: 'update', path: join(codexHome, 'ezra/manifest.json') });
});

it('accepts a newer file already on disk and an omitted entry in a nonempty manifest', () => {
  const { run, codexHome } = repo;
  expect(run('setup').status).toBe(0);
  const path = join(codexHome, 'ezra/manifest.json');
  const data = JSON.parse(readFileSync(path, 'utf8')) as { files: Record<string, string> };
  const guide = join(codexHome, 'ezra/docs/readme.md');
  const agent = join(codexHome, 'agents/ezra-architect.toml');
  data.files[guide] = 'sha256:' + '0'.repeat(64);
  delete data.files[agent];
  writeFileSync(path, JSON.stringify(data));
  const result = preview();
  expect(result.stderr).toBe('');
  expect(JSON.parse(result.stdout)).toEqual([
    expect.objectContaining({ action: 'adopt', path: agent }),
    expect.objectContaining({ action: 'update', path }),
  ]);
  writeFileSync(agent, 'different');
  expect(preview().stderr).toContain(agent);
});

it('rejects an orphan script or a package that would produce an unreadable manifest', () => {
  const { run, resourcesRoot } = repo;
  const dir = join(resourcesRoot, 'foundation/testing/skills/ezra-recovery');
  const skill = join(dir, 'SKILL.md');
  mkdirSync(dir, { recursive: true });
  writeFileSync(skill, '---\nname: ezra-recovery\ndescription: recovery\n---\n');
  writeFileSync(join(dir, 'check.mjs'), 'export {}');
  expect(run('setup').status).toBe(0);
  rmSync(skill);
  expect(preview().stderr).toContain('ezra-recovery/SKILL.md');
  rmSync(dir, { recursive: true });
  const agent = join(resourcesRoot, 'foundation/testing/agents/helper.toml');
  mkdirSync(dirname(agent), { recursive: true });
  writeFileSync(agent, 'name="helper"\ndescription="test"\ndeveloper_instructions="test"');
  expect(preview().stderr).toContain('helper.toml');
});

it('rejects duplicate JSON keys before a matching last digest can authorize deletion', async () => {
  const { run, codexHome } = repo;
  expect(run('setup').status).toBe(0);
  const path = join(codexHome, 'ezra/manifest.json');
  const old = join(codexHome, 'ezra/docs/old.md');
  const text = readFileSync(path, 'utf8');
  writeFileSync(old, 'personal');
  const good = '"sha256:' + createHash('sha256').update('personal').digest('hex') + '"';
  const other = '"sha256:' + '0'.repeat(64) + '"';
  const key = JSON.stringify(old);
  for (const pair of [
    key + ':' + other + ',' + key + ':' + good,
    key + ':' + good + ',' + key + ':' + other,
    key + ':' + other + ',' + key.replace('old.md', '\\u006fld.md') + ':' + good,
  ]) {
    writeFileSync(path, text.replace('"files": {', '"files": {' + pair + ','));
    const result = preview();
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('Duplicate');
  }
  const { assertUniqueManifestKeys } = await import('./manifest.mjs');
  expect(() => assertUniqueManifestKeys(path, '{"files":{},"f\\u0069les":{}}')).toThrow('Duplicate');
  expect(() =>
    assertUniqueManifestKeys(path, JSON.stringify({ files: { name: '"name":{}' }, name: 'name' })),
  ).not.toThrow();
});

it('detects planned aliases even before the parent directory exists', async () => {
  const { assertNoPlannedPathAliases } = await import('./filesystem.mjs');
  const first = join(repo.userHome, 'assets/Icons/a.svg');
  const second = join(repo.userHome, 'assets/icons/b.svg');
  expect(() => assertNoPlannedPathAliases([first, second])).toThrow('icons');
  expect(() => assertNoPlannedPathAliases([second, first])).toThrow('Icons');
  expect(() =>
    assertNoPlannedPathAliases([
      first,
      join(repo.userHome, 'assets/Icons/b.svg'),
      join(repo.userHome, 'other/icons/b.svg'),
    ]),
  ).not.toThrow();
});

it('only replaces the managed block between arbitrary personal bytes', async () => {
  const { instructionsFile, block } = await import('./instructions.mjs');
  const prefix = Buffer.from([255, 13, 10]);
  const suffix = Buffer.from([13, 10, 254]);
  const edited = Buffer.from('<!-- ezra-ai:start -->\r\nlocal\r\n<!-- ezra-ai:end -->');
  const current = Buffer.concat([prefix, edited, suffix]);
  expect(instructionsFile('AGENTS.md', current, 'sha256:' + '0'.repeat(64), 'reinstall')).toEqual(
    Buffer.concat([prefix, block, suffix]),
  );
});

it('requires a valid version, nonempty files, managed paths and digests for recovery', async () => {
  const { manifestData } = await import('./manifest.mjs');
  const digest = 'sha256:' + '0'.repeat(64);
  const good = { schemaVersion: 1, version: '1.2.3-rc.1+build', instructions: digest, files: { '/valid': digest } };
  const decode = (data: object) =>
    manifestData('manifest.json', Buffer.from(JSON.stringify(data)), (path) => path === '/valid', 'reinstall');
  expect(decode(good).files.get('/valid')).toBe(digest);
  for (const fields of [
    { version: undefined },
    { version: '1.2' },
    { version: '1.0.0-01' },
    { version: '1.2.3+bad_' },
    { schemaVersion: 2 },
    { files: {} },
    { files: { '/other': digest } },
    { files: { '/valid': 'bad' } },
    { instructions: 'bad' },
  ]) {
    expect(() => decode({ ...good, ...fields })).toThrow('manifest.json');
  }
});

it('detects a path used as a file and a directory in either order', async () => {
  const { assertNoPlannedPathAliases } = await import('./filesystem.mjs');
  const file = join(repo.userHome, 'assets/catalog');
  const nested = join(file, 'list.txt');
  expect(() => assertNoPlannedPathAliases([file, nested])).toThrow(file);
  expect(() => assertNoPlannedPathAliases([nested, file])).toThrow(file);
});
