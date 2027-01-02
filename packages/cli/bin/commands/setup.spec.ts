import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { createRepository, snapshot } from '../../testing/repository.mjs';

const resources = join(import.meta.dirname, '../../resources');
const guide = 'ezra/docs/foundation/testing/assertions.md';
const skill = '.agents/skills/ezra-brainstorming/SKILL.md';

function write(file: string, content: string) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
}

let repository: ReturnType<typeof createRepository>;

beforeEach(() => {
  repository = createRepository({}, resources);
});

afterEach(() => repository.cleanup());

it('previews the same global writes as setup, leaves cwd alone, and writes nothing on repeat', () => {
  const { codexHome, run, runInProfile, userHome } = repository;
  const original = snapshot(userHome);
  const preview = run('setup', '--agents', 'codex', '--dry-run');

  expect({ status: preview.status, stderr: preview.stderr }).toEqual({ status: 0, stderr: '' });
  expect(preview.writes).toEqual([]);
  expect(snapshot(userHome)).toEqual(original);

  const installed = runInProfile(undefined, 'setup');
  const repeat = run('setup');

  expect({ status: installed.status, stderr: installed.stderr }).toEqual({ status: 0, stderr: '' });
  expect(installed.stdout.split('\n').slice(1)).toEqual(preview.stdout.split('\n').slice(1));
  expect(installed.after).toEqual(installed.before);
  expect(existsSync(join(userHome, skill))).toBe(true);
  expect(existsSync(join(codexHome, 'agents/ezra-architect.toml'))).toBe(true);
  expect(existsSync(join(codexHome, guide))).toBe(true);
  expect(existsSync(join(codexHome, 'ezra/docs/global'))).toBe(false);
  expect(repeat.stdout).toContain('No changes.');
  expect(repeat.writes).toEqual([]);
});

it('protects a locally edited tracked skill even with --force', () => {
  const { run, userHome } = repository;
  expect(run('setup').status).toBe(0);
  const file = join(userHome, skill);
  write(file, 'Local edits.\n');
  const before = snapshot(userHome);

  for (const args of [[], ['--force']]) {
    const result = run('setup', ...args);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(file);
    expect(result.writes).toEqual([]);
    expect(snapshot(userHome)).toEqual(before);
  }
});

it('moves managed guides from the former global directory and preserves personal files', () => {
  const { codexHome, run, userHome } = repository;
  const legacyGuide = join(codexHome, 'ezra/docs/global/foundation/testing/assertions.md');
  const legacyIndex = join(codexHome, 'ezra/docs/global/readme.md');
  const manifest = join(codexHome, 'ezra/manifest.json');
  const personalGuide = join(codexHome, 'ezra/docs/global/notes.md');
  const instructions = join(codexHome, 'AGENTS.md');
  const personalInstructions = 'My instructions.\r\n\r\n';
  const legacyBlock =
    '<!-- ezra-ai:start -->\n' +
    'Read the [Ezra documentation index](ezra/docs/global/readme.md), relative to this global AGENTS.md, for shared instructions that apply to the task.\n' +
    '<!-- ezra-ai:end -->';
  const digest = (content: string) => 'sha256:' + createHash('sha256').update(content).digest('hex');
  const legacyGuideContents = 'Previous guide.\n';
  const legacyIndexContents = 'Previous index.\n';
  write(join(userHome, '.agents/.ezra-owner.json'), JSON.stringify({ codexHome }));
  write(legacyGuide, legacyGuideContents);
  write(legacyIndex, legacyIndexContents);
  write(personalGuide, 'Personal notes.\n');
  write(instructions, personalInstructions + legacyBlock + '\n');
  write(
    manifest,
    JSON.stringify({
      schemaVersion: 1,
      version: '0.0.3',
      instructions: digest(legacyBlock),
      files: {
        [legacyGuide]: digest(legacyGuideContents),
        [legacyIndex]: digest(legacyIndexContents),
      },
    }),
  );

  write(legacyGuide, 'Personal edit to the managed guide.\n');
  const blocked = run('setup');
  expect(blocked.status).toBe(1);
  expect(blocked.stderr).toContain(legacyGuide);
  expect(blocked.writes).toEqual([]);
  write(legacyGuide, legacyGuideContents);

  const preview = run('setup', '--dry-run');
  const upgraded = run('setup');

  expect({ status: preview.status, stderr: preview.stderr }).toEqual({ status: 0, stderr: '' });
  expect(preview.writes).toEqual([]);
  expect(preview.stdout).toContain(`create ${join(codexHome, guide)}`);
  expect(preview.stdout).toContain(`delete ${legacyGuide}`);
  expect({ status: upgraded.status, stderr: upgraded.stderr }).toEqual({ status: 0, stderr: '' });
  expect(upgraded.stdout.split('\n').slice(1)).toEqual(preview.stdout.split('\n').slice(1));
  expect(existsSync(legacyGuide)).toBe(false);
  expect(existsSync(legacyIndex)).toBe(false);
  expect(existsSync(join(codexHome, guide))).toBe(true);
  expect(readFileSync(personalGuide, 'utf8')).toBe('Personal notes.\n');
  expect(readFileSync(instructions, 'utf8')).toMatch(/^My instructions\.\r\n\r\n/);
  expect(readFileSync(instructions, 'utf8')).toContain('(ezra/docs/readme.md)');
  expect(readFileSync(manifest, 'utf8')).not.toContain('/docs/global/');
  expect(run('setup').stdout).toContain('No changes.');
});

it('updates resources while preserving personal instruction bytes and user plans', () => {
  const { codexHome, resourcesRoot, run } = repository;
  const instructions = join(codexHome, 'AGENTS.md');
  const personal = '\ufeffMy instructions\r\nKeep these exact bytes.\r\n';
  write(instructions, personal);
  expect(run('setup').status).toBe(0);
  const tail = '\r\nMy rules after the block.';
  write(instructions, readFileSync(instructions, 'utf8') + tail);
  const plan = join(codexHome, 'ezra/plans/catalog-012345/plan.md');
  write(plan, '---\nstatus: approved\n---\n');
  const source = join(resourcesRoot, 'foundation/testing/knowledge/assertions.md');
  write(source, readFileSync(source, 'utf8') + '\nUpdated guide.\n');

  const updated = run('setup');

  expect({ status: updated.status, stderr: updated.stderr }).toEqual({ status: 0, stderr: '' });
  const content = readFileSync(instructions, 'utf8');
  expect(content.startsWith(personal)).toBe(true);
  expect(content.endsWith(tail)).toBe(true);
  expect(readFileSync(plan, 'utf8')).toBe('---\nstatus: approved\n---\n');
  expect(readFileSync(join(codexHome, guide), 'utf8')).toContain('Updated guide.');
});

it('relocates the managed validator without migrating or overwriting user records', () => {
  const { codexHome, resourcesRoot, run, userHome } = repository;
  const design = 'foundation/design/skills';
  const source = join(resourcesRoot, design);
  const installed = join(userHome, '.agents/skills');
  const previous = 'ezra-writing-plans/scripts/validate-brainstorm.mjs';
  const scripts = 'ezra-brainstorming/scripts';
  const oldValidator = join(installed, previous);

  // Install a previous layout through setup so its manifest owns the old validator.
  rmSync(join(source, scripts), { recursive: true });
  write(join(source, previous), '// Previous validator\n');
  for (const name of ['ezra-brainstorming', 'ezra-writing-plans', 'ezra-review-plan', 'ezra-executing-plans']) {
    const file = join(source, name, 'SKILL.md');
    const content = readFileSync(file, 'utf8')
      .replaceAll(/\((?:\.\.\/ezra-brainstorming\/)?scripts\/validate-brainstorm\.mjs\)/g, `(../${previous})`)
      .replace(
        '(scripts/resolve-brainstorm-directory.mjs)',
        '(../ezra-writing-plans/scripts/resolve-plan-directory.mjs)',
      );
    write(file, content);
  }
  expect(run('setup').status).toBe(0);
  expect(readFileSync(oldValidator, 'utf8')).toBe('// Previous validator\n');
  expect(existsSync(join(installed, scripts))).toBe(false);

  rmSync(join(source, previous));
  cpSync(join(resources, design), source, { recursive: true });
  const plans = join(codexHome, 'ezra/plans/catalog-012345');
  const current = join(codexHome, 'ezra/brainstorms/catalog-012345');
  const plan = join(plans, 'plan.md');
  const old = join(plans, 'brainstorms/import.md');
  const legacyOnly = join(plans, 'brainstorms/export.md');
  const record = join(current, 'import.md');
  write(plan, '---\nstatus: approved\n---\n');
  write(old, 'Old import\r\n');
  write(legacyOnly, 'Only export\n');
  write(record, 'New import\n');

  const preview = run('setup', '--dry-run');
  expect(preview.status).toBe(0);
  expect(preview.writes).toEqual([]);
  expect(preview.stdout).toContain(`delete ${oldValidator}`);
  const updated = run('setup');
  expect({ status: updated.status, stderr: updated.stderr }).toEqual({ status: 0, stderr: '' });
  expect(existsSync(oldValidator)).toBe(false);
  for (const script of ['resolve-brainstorm-directory.mjs', 'validate-brainstorm.mjs']) {
    expect(readFileSync(join(installed, scripts, script))).toEqual(readFileSync(join(source, scripts, script)));
  }
  const repeat = run('setup');
  expect(repeat.stdout).toContain('No changes.');
  expect(repeat.writes).toEqual([]);
  expect(readFileSync(plan, 'utf8')).toBe('---\nstatus: approved\n---\n');
  expect(readFileSync(old, 'utf8')).toBe('Old import\r\n');
  expect(readFileSync(legacyOnly, 'utf8')).toBe('Only export\n');
  expect(readFileSync(record, 'utf8')).toBe('New import\n');
  expect(existsSync(join(current, 'export.md'))).toBe(false);
});

it('rejects a second profile without writes and leaves the original profile usable', () => {
  const { codexHome, root, runInProfile, userHome } = repository;
  const other = join(root, 'another-codex-home');
  expect(runInProfile(codexHome, 'setup').status).toBe(0);
  const before = snapshot(userHome);

  const blocked = runInProfile(other, 'setup');
  const repeat = runInProfile(codexHome, 'setup');

  expect(blocked.status).toBe(1);
  expect(blocked.stderr).toContain(codexHome);
  expect(blocked.writes).toEqual([]);
  expect(existsSync(other)).toBe(false);
  expect(snapshot(userHome)).toEqual(before);
  expect(repeat.status).toBe(0);
  expect(repeat.writes).toEqual([]);
});

it('installs under home and profile directories whose parents cannot be listed', () => {
  const { root, runWithFault } = repository;
  const homeParent = join(root, 'homes');
  const userHome = join(homeParent, 'user');
  const profileParent = join(userHome, 'profiles');
  const codexHome = join(profileParent, 'selected');
  mkdirSync(codexHome, { recursive: true });

  const installed = runWithFault(
    `
    process.env.HOME = process.env.USERPROFILE = ${JSON.stringify(userHome)};
    process.env.CODEX_HOME = ${JSON.stringify(codexHome)};
    const parents = new Set(${JSON.stringify([homeParent, profileParent])});
    const readdir = fs.readdirSync;
    fs.readdirSync = (directory, ...options) => {
      if (parents.has(directory)) {
        throw Object.assign(new Error('Permission denied listing ' + directory), { code: 'EACCES' });
      }
      return readdir(directory, ...options);
    };
  `,
    'setup',
  );

  expect({ status: installed.status, stderr: installed.stderr }).toEqual({ status: 0, stderr: '' });
  expect(existsSync(join(userHome, skill))).toBe(true);
  expect(existsSync(join(codexHome, guide))).toBe(true);
});

it('rejects Claude before creating profile directories', () => {
  const { run, userHome } = repository;
  const result = run('setup', '--agents', 'claude');

  expect(result.status).toBe(1);
  expect(result.stderr).toContain('codex');
  expect(result.writes).toEqual([]);
  expect(snapshot(userHome).size).toBe(0);
});

it('rejects unsupported and missing provider values before creating any files', () => {
  const { run, userHome } = repository;

  const unknown = run('setup', '--agents', 'unknown');
  const missing = run('setup', '--agents');
  const multiple = run('setup', '--agents', 'codex,claude');

  expect([unknown.status, missing.status, multiple.status]).toEqual([1, 1, 1]);
  expect([unknown.writes, missing.writes, multiple.writes]).toEqual([[], [], []]);
  expect(snapshot(userHome).size).toBe(0);
});

it('detects a conflicting skill by its declared name in the legacy directory', () => {
  const { codexHome, run, userHome } = repository;
  const existing = join(codexHome, 'skills/personal-name/SKILL.md');
  write(existing, '---\nname: ezra-brainstorming\ndescription: Personal workflow\n---\n');
  const before = snapshot(userHome);

  const blocked = run('setup');

  expect(blocked.status).toBe(1);
  expect(blocked.stderr).toContain(existing);
  expect(blocked.writes).toEqual([]);
  expect(snapshot(userHome)).toEqual(before);
});

it('blocks an active override and accepts an empty override', () => {
  const { codexHome, run } = repository;
  const override = join(codexHome, 'AGENTS.override.md');
  write(override, 'Use my rules.\n');

  const blocked = run('setup');
  write(override, ' \n');
  const installed = run('setup');

  expect(blocked.status).toBe(1);
  expect(blocked.stderr).toContain(override);
  expect(blocked.writes).toEqual([]);
  expect(installed.status).toBe(0);
  expect(readFileSync(override, 'utf8')).toBe(' \n');
});

it('reports files left by an interrupted first install and succeeds after the owner moves them', () => {
  const { codexHome, run, userHome } = repository;
  const owner = join(userHome, '.agents/.ezra-owner.json');
  write(owner, JSON.stringify({ codexHome }));
  const leftover = join(userHome, skill);
  write(leftover, 'Leftover from an interrupted setup.\n');
  const before = snapshot(userHome);

  const blocked = run('setup', '--dry-run');

  expect(blocked.status).toBe(1);
  expect(blocked.stderr).toContain(leftover);
  expect(blocked.writes).toEqual([]);
  expect(snapshot(userHome)).toEqual(before);

  rmSync(leftover);
  expect(run('setup').status).toBe(0);
  expect(existsSync(join(codexHome, 'ezra/manifest.json'))).toBe(true);
});

it('preserves a changed managed instruction block and reports its path', () => {
  const { codexHome, run, userHome } = repository;
  const instructions = join(codexHome, 'AGENTS.md');
  expect(run('setup').status).toBe(0);
  write(instructions, '<!-- ezra-ai:start -->\nEdited block.\n<!-- ezra-ai:end -->\n');
  const before = snapshot(userHome);

  const blocked = run('setup');

  expect(blocked.status).toBe(1);
  expect(blocked.stderr).toContain(instructions);
  expect(blocked.writes).toEqual([]);
  expect(snapshot(userHome)).toEqual(before);

  const preserved = 'Edited rule moved outside the block.\n';
  write(instructions, preserved);
  expect(run('setup').status).toBe(0);
  expect(readFileSync(instructions, 'utf8').startsWith(preserved)).toBe(true);
});

it('preserves a personal edit made after setup checks the instruction file', () => {
  const { codexHome, runWithFault } = repository;
  const instructions = join(codexHome, 'AGENTS.md');
  write(instructions, 'My original instructions.\n');

  const failed = runWithFault(
    `
    const chmod = fs.chmodSync;
    fs.chmodSync = (file, mode) => {
      if (resolve(file, '..') === ${JSON.stringify(codexHome)}) {
        fs.writeFileSync(${JSON.stringify(instructions)}, 'My concurrent edit.\\n');
      }
      chmod(file, mode);
    };
  `,
    'setup',
  );

  expect(failed.status).toBe(1);
  expect(failed.stderr).toContain('File changed during setup.');
  expect(readFileSync(instructions, 'utf8')).toBe('My concurrent edit.\n');
  expect(existsSync(join(codexHome, 'ezra/manifest.json'))).toBe(false);
});

it('rejects writing through a linked skills directory', () => {
  const { root, run, userHome } = repository;
  const outside = join(root, 'other-skills');
  mkdirSync(outside);
  mkdirSync(join(userHome, '.agents'));
  symlinkSync(outside, join(userHome, '.agents/skills'), 'dir');
  const before = snapshot(userHome);

  const result = run('setup');

  expect(result.status).toBe(1);
  expect(result.stderr).toContain('symbolic link');
  expect(result.writes).toEqual([]);
  expect(snapshot(userHome)).toEqual(before);
  expect(snapshot(outside).size).toBe(0);
});

it('rejects a case alias below the managed home directory', () => {
  const { run, userHome } = repository;
  const alias = join(userHome, '.agents/Skills');
  mkdirSync(alias, { recursive: true });
  const before = snapshot(userHome);

  const result = run('setup');

  expect(result.status).toBe(1);
  expect(result.stderr).toContain(alias);
  expect(result.writes).toEqual([]);
  expect(snapshot(userHome)).toEqual(before);
});

it('retries an update after the filesystem rejects a replacement', () => {
  const { codexHome, resourcesRoot, run, runWithFault } = repository;
  expect(run('setup').status).toBe(0);
  const manifest = join(codexHome, 'ezra/manifest.json');
  const originalManifest = readFileSync(manifest);
  const source = join(resourcesRoot, 'foundation/testing/knowledge/assertions.md');
  write(source, readFileSync(source, 'utf8') + '\nUpdated guide.\n');

  const failed = runWithFault(
    `
    const rename = fs.renameSync;
    fs.renameSync = (from, to) => {
      if (to === ${JSON.stringify(manifest)}) throw new Error('Simulated write failure');
      rename(from, to);
    };
  `,
    'setup',
  );

  expect(failed.status).toBe(1);
  expect(failed.stderr).toContain(manifest);
  expect(failed.stderr).toContain(join(codexHome, guide));
  expect(readFileSync(manifest)).toEqual(originalManifest);
  expect(run('setup').status).toBe(0);
  expect(run('setup').writes).toEqual([]);
});

it('adopts a guide, skill, and agent left by an interrupted update without rewriting them', () => {
  const { codexHome, resourcesRoot, run, runWithFault, userHome } = repository;
  const manifest = join(codexHome, 'ezra/manifest.json');
  expect(run('setup').status).toBe(0);
  const originalManifest = readFileSync(manifest);
  write(
    join(resourcesRoot, 'foundation/testing/knowledge/recovery.md'),
    '---\ntitle: Recovery\ndescription: A guide\n---\n',
  );
  write(
    join(resourcesRoot, 'foundation/testing/skills/ezra-recovery/SKILL.md'),
    '---\nname: ezra-recovery\ndescription: A skill\n---\n',
  );
  write(
    join(resourcesRoot, 'foundation/testing/agents/ezra-recovery.toml'),
    'name = "ezra-recovery"\ndescription = "An agent"\ndeveloper_instructions = "Review recovery."\n',
  );
  const paths = [
    join(codexHome, 'ezra/docs/foundation/testing/recovery.md'),
    join(userHome, '.agents/skills/ezra-recovery/SKILL.md'),
    join(codexHome, 'agents/ezra-recovery.toml'),
  ];

  const failed = runWithFault(
    `
    const rename = fs.renameSync;
    fs.renameSync = (from, to) => {
      if (to === ${JSON.stringify(manifest)}) throw new Error('Simulated manifest write failure');
      rename(from, to);
    };
  `,
    'setup',
  );
  expect(failed.status).toBe(1);
  expect(failed.stderr).toContain('Simulated manifest write failure');
  expect(readFileSync(manifest)).toEqual(originalManifest);
  const installed = paths.map((path) => ({ bytes: readFileSync(path), inode: statSync(path).ino }));

  const blocked = run('setup');
  const preview = run('setup', '--force', '--dry-run');
  const retried = run('setup', '--force');
  const repeated = run('setup');

  expect(blocked.status).toBe(1);
  expect(blocked.writes).toEqual([]);
  expect(preview.status).toBe(0);
  expect(preview.writes).toEqual([]);
  expect({ status: retried.status, stderr: retried.stderr }).toEqual({ status: 0, stderr: '' });
  expect(retried.stdout.split('\n').slice(1)).toEqual(preview.stdout.split('\n').slice(1));
  const recorded = JSON.parse(readFileSync(manifest, 'utf8')) as { files: Record<string, string> };
  paths.forEach((path, index) => {
    expect(retried.stdout).toContain(`adopt ${path}`);
    expect(recorded.files[path]).toMatch(/^sha256:[a-f0-9]{64}$/);
    expect({ bytes: readFileSync(path), inode: statSync(path).ino }).toEqual(installed[index]);
  });
  expect(repeated.stdout).toContain('No changes.');
  expect(repeated.writes).toEqual([]);
});

it('keeps a conflicting unrecorded resource when forced setup finds different bytes', () => {
  const { codexHome, resourcesRoot, run, userHome } = repository;
  expect(run('setup').status).toBe(0);
  write(
    join(resourcesRoot, 'foundation/testing/knowledge/recovery.md'),
    '---\ntitle: Recovery\ndescription: A guide\n---\n',
  );
  const path = join(codexHome, 'ezra/docs/foundation/testing/recovery.md');
  write(path, 'Personal guide.\n');
  const before = snapshot(userHome);

  const blocked = run('setup', '--force');

  expect(blocked.status).toBe(1);
  expect(blocked.stderr).toContain(path);
  expect(blocked.writes).toEqual([]);
  expect(snapshot(userHome)).toEqual(before);
});

it('keeps the previous manifest when a resource changes during adoption', () => {
  const { codexHome, resourcesRoot, run, runWithFault } = repository;
  expect(run('setup').status).toBe(0);
  const manifest = join(codexHome, 'ezra/manifest.json');
  const originalManifest = readFileSync(manifest);
  const path = join(codexHome, 'ezra/docs/foundation/testing/recovery.md');
  const contents = '---\ntitle: Recovery\ndescription: A guide\n---\n';
  write(join(resourcesRoot, 'foundation/testing/knowledge/recovery.md'), contents);
  write(path, contents);

  const blocked = runWithFault(
    `
    const chmod = fs.chmodSync;
    fs.chmodSync = (file, mode) => {
      if (resolve(file, '..') === ${JSON.stringify(dirname(manifest))}) {
        fs.writeFileSync(${JSON.stringify(path)}, 'Personal edit.\\n');
      }
      chmod(file, mode);
    };
  `,
    'setup',
    '--force',
  );

  expect(blocked.status).toBe(1);
  expect(blocked.stderr).toContain(path);
  expect(readFileSync(path, 'utf8')).toBe('Personal edit.\n');
  expect(readFileSync(manifest)).toEqual(originalManifest);
});

it('retries when an upgraded instructions block reached disk but the manifest did not', () => {
  const { codexHome, packageRoot, run, runWithFault } = repository;
  const instructions = join(codexHome, 'AGENTS.md');
  const manifest = join(codexHome, 'ezra/manifest.json');
  expect(run('setup').status).toBe(0);
  const oldManifest = readFileSync(manifest);
  const implementation = join(packageRoot, 'bin/synchronization/instructions.mjs');
  const original = readFileSync(implementation, 'utf8');
  const updated = original.replace('Read the [Ezra', 'Consult the [Ezra');
  expect(updated).not.toBe(original);
  write(implementation, updated);

  const failed = runWithFault(
    `
    const rename = fs.renameSync;
    fs.renameSync = (from, to) => {
      if (to === ${JSON.stringify(manifest)}) throw new Error('Simulated manifest write failure');
      rename(from, to);
    };
  `,
    'setup',
  );

  expect(failed.status).toBe(1);
  expect(readFileSync(instructions, 'utf8')).toContain('Consult the [Ezra');
  expect(readFileSync(manifest)).toEqual(oldManifest);
  const retry = run('setup');
  expect({ status: retry.status, stderr: retry.stderr }).toEqual({ status: 0, stderr: '' });
  expect(run('setup').writes).toEqual([]);
});

it('removes partially written staging files after a failed write', () => {
  const { runWithFault, userHome } = repository;

  const failed = runWithFault(
    `
    const write = fs.writeFileSync;
    fs.writeFileSync = (file, bytes, options) => {
      if (typeof file === 'number' || (typeof file === 'string' && file.endsWith('.tmp'))) {
        write(file, bytes.subarray(0, 1), options);
        throw new Error('Simulated partial staging write');
      }
      write(file, bytes, options);
    };
  `,
    'setup',
  );

  expect(failed.status).toBe(1);
  expect(failed.stderr).toContain('Simulated partial staging write');
  expect([...snapshot(userHome).keys()]).toEqual(['.agents']);
});
