import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  chmodSync,
  existsSync,
  linkSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

import { createRepository, snapshot } from '../../testing/repository.mjs';
import toolkit from '../../package.json' with { type: 'json' };

type Manifest = { schemaVersion: number; version: string; instructions: string; files: Record<string, string> };
let repo: ReturnType<typeof createRepository>;
let skill: string, guide: string, manifest: string, instructions: string, owner: string;
beforeEach(() => {
  repo = createRepository({ 'package.json': '{"version":"999.0.0"}' }, join(import.meta.dirname, '../../resources'));
  skill = join(repo.userHome, '.agents/skills/ezra-analyze/SKILL.md');
  guide = join(repo.codexHome, 'ezra/docs/readme.md');
  manifest = join(repo.codexHome, 'ezra/manifest.json');
  instructions = join(repo.codexHome, 'AGENTS.md');
  owner = join(repo.userHome, '.agents/.ezra-owner.json');
});
afterEach(() => repo.cleanup());

function install() {
  const result = repo.run('setup');
  expect({ status: result.status, stderr: result.stderr }).toEqual({ status: 0, stderr: '' });
}

function write(path: string, content: string) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
}

it('restores tracked edits and missing resources from the running package only', () => {
  const { run, resourcesRoot, userHome, codexHome } = repo;
  write(join(resourcesRoot, 'foundation/analysis/skills/ezra-analyze/assets/example.txt'), 'original');
  install();
  const files = [
    skill,
    guide,
    instructions,
    join(userHome, '.agents/skills/ezra-analyze/assets/example.txt'),
    join(userHome, '.agents/skills/ezra-brainstorming/scripts/validate-brainstorm.mjs'),
    join(codexHome, 'agents/ezra-architect.toml'),
    join(codexHome, 'ezra/docs/foundation/testing/assertions.md'),
  ];
  const personal = [
    'config.toml',
    'agents/personal.toml',
    'ezra/plans/project/task.md',
    'ezra/brainstorms/project/task.md',
    'ezra/plans/project/brainstorms/task.md',
  ].map((name) => join(codexHome, name));
  personal.push(join(dirname(skill), 'notes.md'), join(userHome, '.agents/skills/personal/SKILL.md'));
  for (const path of personal) write(path, 'personal\r\n');
  const clean = snapshot(userHome);
  for (const path of files.slice(1)) rmSync(path);
  write(skill, 'changed');
  const before = snapshot(userHome);
  const preview = run('reinstall', '--yes', '--dry-run');
  expect(preview.status).toBe(0);
  expect(preview.stdout).toContain(toolkit.version);
  expect(preview.stdout).toContain(codexHome);
  expect(preview.stdout).toContain('restore ' + skill);
  expect(preview.stdout).toContain('create ' + guide);
  expect(preview.stdout + preview.stderr).not.toContain('[y/N]');
  expect(preview.writes).toEqual([]);
  expect(snapshot(userHome)).toEqual(before);
  const result = run('reinstall', '--yes');
  expect(result.stderr).toBe('');
  expect(result.status).toBe(0);
  expect(result.stdout).toContain('Reinstall complete');
  expect(actions(result.stdout)).toEqual(actions(preview.stdout));
  expect(result.stdout).not.toContain('[y/N]');
  expect(result.before).toEqual(result.after);
  expect(snapshot(userHome)).toEqual(clean);
  for (const args of [['reinstall', '--dry-run'], ['setup']]) {
    const again = run(...args);
    expect(again.status).toBe(0);
    expect(again.stdout).toContain('No changes.');
    expect(again.writes).toEqual([]);
  }
});

function digest(bytes: Buffer | string) {
  return 'sha256:' + createHash('sha256').update(bytes).digest('hex');
}

function upgrade() {
  const { resourcesRoot, packageRoot } = repo;
  const pkg = join(packageRoot, 'package.json');
  const version = '2.1.0';
  write(pkg, JSON.stringify({ ...toolkit, version }));
  const assets = 'foundation/analysis/skills/ezra-analyze/assets';
  const src = join(resourcesRoot, assets, 'new.txt');
  const added = join(dirname(skill), 'assets/new.txt');
  write(src, 'new content');
  return { version, added };
}

function actions(text: string) {
  return text.split('\n').filter((line) => /^(create|delete|adopt|restore|update) /.test(line));
}

function interactive(reply: string, onPrompt?: () => void, codexHome = repo.codexHome) {
  const { projectRoot, userHome, packageRoot } = repo;
  const tracker = pathToFileURL(join(import.meta.dirname, '../../testing/track-writes.mjs')).href;
  const tty = 'process.stdin.isTTY=true;process.stdout.isTTY=true;';
  return new Promise<{ status: number | null; stdout: string; stderr: string; preview: string; writes: string }>(
    (resolve, reject) => {
      const child = spawn(
        process.execPath,
        [
          '--import',
          tracker,
          '--import',
          'data:text/javascript,' + encodeURIComponent(tty),
          join(packageRoot, 'bin/index.mjs'),
          'reinstall',
        ],
        {
          cwd: projectRoot,
          env: {
            ...process.env,
            HOME: userHome,
            USERPROFILE: userHome,
            CODEX_HOME: codexHome,
            FORCE_COLOR: undefined,
            NO_COLOR: '1',
          },
          stdio: ['pipe', 'pipe', 'pipe', 'pipe'],
          timeout: 6000,
        },
      );
      let stdout = '',
        stderr = '',
        writes = '',
        preview = '';
      child.on('error', reject);
      child.stdio[3]!.on('data', (data) => {
        writes += data;
      });
      child.stderr.on('data', (data) => {
        stderr += data;
      });
      child.stdout.on('data', (data) => {
        stdout += data;
        if (!preview && stdout.includes('[y/N]')) {
          preview = stdout;
          try {
            onPrompt?.();
            child.stdin.end(reply);
          } catch (error) {
            child.kill();
            reject(error);
          }
        }
      });
      child.on('close', (status) => resolve({ status, stdout, stderr, preview, writes }));
    },
  );
}

it.each([
  ['Enter', '\n'],
  ['no', 'n\n'],
  ['EOF', ''],
  ['interrupt', '\x03'],
])(
  'keeps the profile untouched on %s',
  async (_, reply) => {
    install();
    write(skill, 'edited');
    const before = snapshot(repo.userHome);
    const result = await interactive(reply);
    expect(result.preview).toContain('[y/N]');
    expect(result.stdout).toContain('Cancelled');
    expect(result.stdout).not.toContain('Reinstall complete');
    expect(result.writes).toBe('');
    expect(snapshot(repo.userHome)).toEqual(before);
  },
  10000,
);

it('requires consent without a terminal and previews both losses before accepting y', async () => {
  const retired = join(repo.resourcesRoot, 'foundation/testing/skills/ezra-retired/SKILL.md');
  const asset = 'foundation/analysis/skills/ezra-analyze/assets/changed.txt';
  const changed = join(dirname(skill), 'assets/changed.txt');
  write(join(repo.resourcesRoot, asset), 'v1');
  write(retired, '---\nname: ezra-retired\ndescription: example\n---\n');
  install();
  const old = join(repo.userHome, '.agents/skills/ezra-retired/SKILL.md');
  const notes = join(dirname(old), 'notes.md');
  write(notes, 'mine');
  rmSync(dirname(retired), { recursive: true });
  const { version, added } = upgrade();
  write(join(repo.resourcesRoot, asset), 'v2');
  const original = readFileSync(skill);
  const personal = 'My instruction\r\n';
  const clean = readFileSync(instructions, 'utf8');
  write(skill, 'edited');
  write(instructions, personal + clean.replace('Read the', 'Locally modified'));
  const before = snapshot(repo.userHome);
  const refused = repo.run('reinstall');
  expect(refused.stderr).toContain('--yes');
  expect(refused.writes).toEqual([]);
  const preview = repo.run('reinstall', '--dry-run');
  expect(preview.status).toBe(0);
  expect(preview.writes).toEqual([]);
  expect(preview.stdout + preview.stderr).not.toContain('[y/N]');
  expect(snapshot(repo.userHome)).toEqual(before);
  const result = await interactive('y\n');
  expect(actions(result.preview)).toEqual(actions(preview.stdout));
  for (const file of [skill, instructions])
    expect(result.preview).toContain('restore ' + file + ' (local edits will be lost)');
  expect(result.preview).toContain('delete ' + old);
  expect(result.preview).toContain('update ' + changed);
  expect(readFileSync(changed, 'utf8')).toBe('v2');
  expect(result.preview).toContain('create ' + added);
  expect(result.stderr).toBe('');
  expect(result.status).toBe(0);
  expect(readFileSync(skill)).toEqual(original);
  expect(readFileSync(instructions, 'utf8')).toBe(personal + clean);
  expect(existsSync(old)).toBe(false);
  expect(readFileSync(notes, 'utf8')).toBe('mine');
  expect(readFileSync(added, 'utf8')).toBe('new content');
  const state = JSON.parse(readFileSync(manifest, 'utf8')) as Manifest;
  expect(state.version).toBe(version);
  expect(state.files[added]).toBe(digest('new content'));
  expect(state.files[old]).toBeUndefined();
  expect(state.files[changed]).toBe(digest('v2'));
  expect(repo.run('setup').stdout).toContain('No changes.');
}, 10000);

it('compares bytes even if the last action is still restore after the prompt', async () => {
  install();
  write(skill, 'first');
  write(guide, 'last');
  const result = await interactive('yes\n', () => write(guide, 'new edit'));
  expect(result.preview).toContain('restore ' + guide);
  expect(result.status).toBe(1);
  expect(result.stderr).toContain(guide);
  expect(result.writes).toBe('');
  expect(readFileSync(skill, 'utf8')).toBe('first');
  expect(readFileSync(guide, 'utf8')).toBe('new edit');
}, 10000);

it('uses the default home when CODEX_HOME is absent and allows an explicit yes', () => {
  const { runInProfile } = repo;
  expect(runInProfile(undefined, 'setup').status).toBe(0);
  const original = readFileSync(skill);
  write(skill, 'damaged');
  const result = runInProfile(undefined, 'reinstall', '--yes');
  expect(result.status).toBe(0);
  expect(result.stdout).toContain(repo.codexHome);
  expect(result.stdout).toContain('local edits will be lost');
  expect(readFileSync(skill)).toEqual(original);
});

function expectBlocked(path: string, reason: RegExp, hidden?: string, version = toolkit.version) {
  const before = snapshot(repo.userHome);
  for (const flags of [['--dry-run'], [], ['--yes'], ['--yes', '--dry-run']]) {
    const result = repo.run('reinstall', ...flags);
    const output = result.stdout + result.stderr;
    expect(result.status).toBe(1);
    expect(result.stdout).toContain(repo.codexHome);
    expect(result.stdout).toContain(version);
    expect(result.stderr).toContain(path);
    expect(result.stderr).toMatch(reason);
    expect(result.stderr).toMatch(/retry|setup first/);
    expect(output).not.toContain('TEST_SECRET');
    if (hidden) expect(output).not.toContain(hidden);
    expect(output).not.toContain('[y/N]');
    expect(actions(output)).toEqual([]);
    expect(result.writes).toEqual([]);
    expect(result.after).toEqual(result.before);
    expect(isDeepStrictEqual(snapshot(repo.userHome), before)).toBe(true);
  }
}

it('directs a fresh profile to setup', () => expectBlocked(repo.codexHome, /setup first/));

it.each(['missing', 'invalid', 'foreign', 'duplicate'])(
  'blocks a %s owner',
  (kind) => {
    install();
    if (kind === 'duplicate') {
      write(owner, '{"codexHome":"/other","codexHome":' + JSON.stringify(repo.codexHome) + '}');
      return expectBlocked(owner, /Duplicate/);
    }
    if (kind === 'missing') rmSync(owner);
    else write(owner, kind === 'invalid' ? 'TEST_SECRET' : JSON.stringify({ codexHome: repo.projectRoot }));
    expectBlocked(owner, /owner|Invalid JSON/);
  },
  15000,
);

it.each([
  'missing',
  'invalid',
  'empty',
  'schema',
  'version',
  'instructions',
  'path',
  'digest',
  'duplicate',
  'untracked',
  'modified obsolete',
])(
  'blocks a manifest conflict (%s)',
  (kind) => {
    install();
    write(skill, 'edited');
    const old = join(dirname(guide), 'obsolete.md');
    const raw = readFileSync(manifest, 'utf8');
    const data = JSON.parse(raw) as Manifest;
    switch (kind) {
      case 'missing':
        rmSync(manifest);
        return expectBlocked(manifest, /interrupted setup/);
      case 'invalid':
        write(manifest, 'TEST_SECRET');
        return expectBlocked(manifest, /JSON/);
      case 'empty':
        data.files = {};
        break;
      case 'schema':
        data.schemaVersion = 2;
        break;
      case 'version':
        data.version = '1.2';
        break;
      case 'instructions':
        data.instructions = 'bad';
        break;
      case 'path':
        data.files[owner] = digest('mine');
        break;
      case 'digest':
        data.files[guide] = 'bad';
        break;
      case 'duplicate': {
        write(old, 'mine');
        const entry = JSON.stringify(old) + ':';
        const duplicated = raw.replace(
          '"files": {',
          '"files": {' + entry + JSON.stringify(digest('other')) + ',' + entry + JSON.stringify(digest('mine')) + ',',
        );
        expect(duplicated.split(entry)).toHaveLength(3);
        write(manifest, duplicated);
        return expectBlocked(manifest, /Duplicate/);
      }
      case 'untracked':
        delete data.files[guide];
        write(guide, 'mine');
        break;
      case 'modified obsolete':
        data.files[old] = digest('old');
        write(old, 'mine');
        break;
    }
    write(manifest, JSON.stringify(data));
    if (kind === 'untracked') return expectBlocked(guide, /untracked/);
    if (kind === 'modified obsolete') return expectBlocked(old, /modified obsolete/);
    expectBlocked(manifest, /Invalid|Empty/);
  },
  15000,
);

it.each([
  '<!-- ezra-ai:end -->',
  '<!-- ezra-ai:start -->',
  '<!-- ezra-ai:end -->\n<!-- ezra-ai:start -->',
  '<!-- ezra-ai:start -->\n<!-- ezra-ai:start -->\n<!-- ezra-ai:end -->',
])(
  'rejects ambiguous markers %s',
  (text) => {
    install();
    write(skill, 'edited');
    write(instructions, text);
    expectBlocked(instructions, /block/);
  },
  15000,
);

it('reports only the first of two conflicts', () => {
  install();
  write(instructions, '<!-- ezra-ai:end -->');
  const override = join(repo.codexHome, 'AGENTS.override.md');
  write(override, 'TEST_SECRET');
  expectBlocked(override, /override/, instructions);
}, 15000);

it.each(['agent', 'skill'])(
  'detects a conflicting %s declaration elsewhere',
  (kind) => {
    install();
    write(skill, 'edited');
    const other = join(repo.codexHome, kind === 'agent' ? 'agents/other.toml' : 'skills/other/SKILL.md');
    write(other, kind === 'agent' ? 'name="ezra-architect"' : '---\nname: ezra-analyze\ndescription: test\n---\n');
    expectBlocked(other, /Name .*conflicts/);
  },
  15000,
);

it.each(['symlink', 'hard link', 'alias'])(
  'protects an unsafe path (%s)',
  (kind) => {
    install();
    write(skill, 'edited');
    const other = join(dirname(guide), 'other.md');
    renameSync(guide, other);
    if (kind === 'symlink') symlinkSync(other, guide);
    else if (kind === 'hard link') linkSync(other, guide);
    else renameSync(other, join(dirname(guide), 'README.md'));
    expectBlocked('readme.md', /symbolic link|hard link|conflicts/);
  },
  15000,
);

it.each(['invalid YAML', 'orphan', 'invalid role'])(
  'rejects damaged package resources (%s)',
  (kind) => {
    const dir = join(repo.resourcesRoot, 'foundation/testing/skills/ezra-recovery');
    const source = join(dir, 'SKILL.md');
    write(source, '---\nname: ezra-recovery\ndescription: example\n---\n');
    write(join(dir, 'check.mjs'), 'export {}');
    install();
    write(skill, 'edited');
    if (kind === 'orphan') {
      rmSync(source);
      return expectBlocked('ezra-recovery/SKILL.md', /Missing bundled skill/);
    }
    if (kind === 'invalid role') {
      write(
        join(repo.resourcesRoot, 'foundation/testing/agents/helper.toml'),
        'name="helper"\ndescription="test"\ndeveloper_instructions="test"',
      );
      return expectBlocked('helper.toml', /Invalid installed file/);
    }
    write(source, '---\nname: ezra-recovery\ndescription: example\nextra: [TEST_SECRET\n---\n');
    expectBlocked(repo.resourcesRoot, /Invalid bundled/);
  },
  15000,
);

it('detects different spellings of a directory before creating it', () => {
  install();
  const dir = join(repo.resourcesRoot, 'foundation/analysis/skills/ezra-analyze/assets');
  write(join(dir, 'Icons/a.svg'), 'a');
  if (existsSync(join(dir, 'icons'))) {
    // A case-insensitive volume can only represent both spellings across releases.
    const previous = JSON.parse(readFileSync(manifest, 'utf8')) as Manifest;
    previous.files[join(dirname(skill), 'assets/icons/b.svg')] = digest('b');
    write(manifest, JSON.stringify(previous));
  } else {
    write(join(dir, 'icons/b.svg'), 'b');
  }
  expectBlocked('assets/', /Conflicting installation paths/);
  expect(existsSync(join(dirname(skill), 'assets'))).toBe(false);
}, 15000);

function failDuringApply(script: string, completed: string[], path: string) {
  const result = repo.runWithFault(script, 'reinstall', '--yes');
  expect(result.status).toBe(1);
  expect(result.stdout).not.toContain('Reinstall complete');
  expect(result.stderr).toContain(path);
  expect(result.stderr).toContain('ezra-ai reinstall --dry-run');
  expect(result.stderr).toContain('same version and profile');
  if (completed.length)
    expect(result.stderr).toContain('Already applied:\n' + completed.join('\n') + '\nFix the error');
  else expect(result.stderr).toContain('No file changes completed.');
  return result;
}

it.each(['next file', 'manifest', 'owner'])('stops after the first publication when the %s changes', (kind) => {
  install();
  const original = readFileSync(skill);
  write(skill, 'first');
  write(guide, 'last');
  const path = kind === 'manifest' ? manifest : kind === 'owner' ? owner : guide;
  const before = readFileSync(path, 'utf8');
  const script = `
 const rename=fs.renameSync;
 fs.renameSync=(from,to)=>{
   rename(from,to);
   if(to===${JSON.stringify(skill)})fs.appendFileSync(${JSON.stringify(path)},' ');
 };
 `;
  failDuringApply(script, [skill], path);
  expect(readFileSync(skill)).toEqual(original);
  expect(readFileSync(path, 'utf8')).toBe(before + ' ');
  if (path !== guide) expect(readFileSync(guide, 'utf8')).toBe('last');
});

it.each(['restored', 'adopted'])('checks the %s file again before publishing the manifest', (kind) => {
  install();
  const previous = readFileSync(manifest);
  const { added } = upgrade();
  write(added, 'new content');
  write(skill, 'local');
  const path = kind === 'adopted' ? added : skill;
  const script = `
 const chmod=fs.chmodSync;
 fs.chmodSync=(file,mode)=>{
   chmod(file,mode);
   if(resolve(file,'..')===${JSON.stringify(dirname(manifest))})fs.writeFileSync(${JSON.stringify(path)},'external edit');
 };
 `;
  failDuringApply(script, [skill], path);
  expect(readFileSync(manifest)).toEqual(previous);
  expect(readFileSync(path, 'utf8')).toBe('external edit');
});

it('rejects a late edit even after the new manifest has been published', () => {
  install();
  const original = readFileSync(skill);
  const { version, added } = upgrade();
  write(added, 'new content');
  write(skill, 'local');
  const script = `
 const rename=fs.renameSync;
 fs.renameSync=(from,to)=>{
   rename(from,to);
   if(to===${JSON.stringify(manifest)})fs.writeFileSync(${JSON.stringify(skill)},'external edit');
 };
 `;
  const result = failDuringApply(script, [skill, 'adopt ' + added, manifest], skill);
  expect(result.stderr).toContain('Conflict');
  const state = JSON.parse(readFileSync(manifest, 'utf8')) as Manifest;
  expect(state.version).toBe(version);
  expect(state.files[skill]).toBe(digest(original));
  expect(readFileSync(skill, 'utf8')).toBe('external edit');
});

it('cleans the temporary file and reports no publications on a failed write', () => {
  install();
  write(skill, 'local');
  const before = snapshot(repo.userHome);
  const script = `
 const write=fs.writeFileSync;
 fs.writeFileSync=(file,...args)=>{
   if(typeof file==='number')throw new Error('disk full');
   return write(file,...args);
 };
 `;
  const result = failDuringApply(script, [], skill);
  expect(result.stderr).toContain('disk full');
  expect(snapshot(repo.userHome)).toEqual(before);
});

it('reports a published new file if its temporary hard link cannot be removed', () => {
  install();
  const previous = readFileSync(manifest);
  const { added } = upgrade();
  const script = `
 const remove=fs.rmSync;
 fs.rmSync=(file,...args)=>{
  if(resolve(file,'..')===${JSON.stringify(dirname(added))})throw new Error('cleanup failed');
  return remove(file,...args);
 };
 `;
  const result = failDuringApply(script, [added], added);
  expect(result.stderr).toContain('same device and inode');
  expect(result.stderr).toContain('remove only the temporary entry');
  const temporary = result.stderr.match(/Cannot clean up "([^"]+\.tmp)"/)?.[1];
  expect(temporary).toBeDefined();
  expect(statSync(temporary!).ino).toBe(statSync(added).ino);
  expect(readFileSync(added, 'utf8')).toBe('new content');
  expect(readFileSync(manifest)).toEqual(previous);
});

it('adopts a published file on retry only while its bytes still match', () => {
  install();
  const previous = readFileSync(manifest);
  const { added, version } = upgrade();
  const script = `
 const rename=fs.renameSync;
 fs.renameSync=(from,to)=>{
   if(to===${JSON.stringify(manifest)})throw new Error('manifest locked');
   rename(from,to);
 };
 `;
  failDuringApply(script, [added], manifest);
  expect(readFileSync(manifest)).toEqual(previous);
  expect(readFileSync(added, 'utf8')).toBe('new content');
  const inode = statSync(added).ino;
  const preview = repo.run('reinstall', '--dry-run');
  expect(actions(preview.stdout)).toEqual(['adopt ' + added, 'update ' + manifest]);
  expect(preview.writes).toEqual([]);
  write(added, 'edited after interruption');
  expectBlocked(added, /untracked/, undefined, version);
  write(added, 'new content');
  const retry = repo.run('reinstall', '--yes');
  expect(retry.status).toBe(0);
  expect(actions(retry.stdout)).toEqual(actions(preview.stdout));
  expect(statSync(added).ino).toBe(inode);
  const state = JSON.parse(readFileSync(manifest, 'utf8')) as Manifest;
  expect(state.version).toBe(version);
  expect(state.files[added]).toBe(digest('new content'));
  expect(repo.run('setup').stdout).toContain('No changes.');
}, 15000);

it('refuses an installed package version change during confirmation', async () => {
  install();
  write(skill, 'changed');
  const pkg = join(repo.packageRoot, 'package.json');
  const result = await interactive('yes\n', () => write(pkg, JSON.stringify({ ...toolkit, version: '8.0.1' })));
  expect(result.status).toBe(1);
  expect(result.stderr).toContain(pkg);
  expect(result.writes).toBe('');
  expect(readFileSync(skill, 'utf8')).toBe('changed');
}, 10000);

it('restores the selected profile outside HOME without creating the default profile', () => {
  const profile = join(repo.root, 'custom');
  const run = (...args: string[]) => repo.runInProfile(profile, ...args);
  expect(run('setup').status).toBe(0);
  const target = join(profile, 'AGENTS.md');
  const original = readFileSync(target);
  write(target, 'personal');
  const preview = run('reinstall', '--dry-run');
  expect(preview.stdout).toContain(profile);
  expect(preview.writes).toEqual([]);
  expect(readFileSync(target, 'utf8')).toBe('personal');
  const result = run('reinstall', '--yes');
  expect(result.status).toBe(0);
  expect(actions(result.stdout)).toEqual(actions(preview.stdout));
  expect(readFileSync(target)).toEqual(Buffer.concat([Buffer.from('personal\n\n'), original]));
  expect(existsSync(repo.codexHome)).toBe(false);
});

it('rejects invalid UTF-8 before a damaged manifest can delete a personal file', () => {
  const source = join(repo.resourcesRoot, 'foundation/analysis/skills/ezra-analyze/a.txt');
  write(source, '');
  install();
  rmSync(source);
  const personal = join(dirname(skill), '\uFFFD.txt');
  write(personal, '');
  const bytes = readFileSync(manifest);
  const index = bytes.indexOf('/a.txt"');
  expect(index).toBeGreaterThan(0);
  bytes[index + 1] = 0xff;
  writeFileSync(manifest, bytes);
  expectBlocked(manifest, /UTF-8/);
  const forced = repo.run('setup', '--force');
  expect(forced.status).toBe(1);
  expect(forced.stderr).toContain(manifest);
  expect(forced.writes).toEqual([]);
  expect(readFileSync(personal, 'utf8')).toBe('');
}, 15000);

it('rejects invalid UTF-8 anywhere in the profile owner', () => {
  install();
  write(skill, 'local edit');
  const data = Buffer.from(JSON.stringify({ codexHome: repo.codexHome, note: 'placeholder' }));
  data[data.indexOf('placeholder')] = 0xff;
  writeFileSync(owner, data);
  expectBlocked(owner, /UTF-8/);
}, 15000);

it('accepts a properly encoded replacement character in a managed filename', () => {
  write(join(repo.resourcesRoot, 'foundation/analysis/skills/ezra-analyze/\uFFFD.txt'), 'original');
  install();
  const asset = join(dirname(skill), '\uFFFD.txt');
  write(asset, 'edited');
  const result = repo.run('reinstall', '--yes');
  expect(result.status).toBe(0);
  expect(readFileSync(asset, 'utf8')).toBe('original');
});

it('does not merge two blocks with padded inner markers across personal instructions', () => {
  install();
  const block = readFileSync(instructions, 'utf8');
  const first = block.replace('<!-- ezra-ai:end -->', '<!-- ezra-ai:end -->  ');
  const second = block.replace('<!-- ezra-ai:start -->', '\t<!-- ezra-ai:start -->');
  write(instructions, first + 'Keep this personal instruction.\r\n' + second);
  expectBlocked(instructions, /block/);
}, 15000);

it('rechecks the selected profile symlink after confirmation', async () => {
  const alias = join(repo.root, 'active');
  const other = join(repo.root, 'other');
  mkdirSync(repo.codexHome);
  mkdirSync(other);
  symlinkSync(repo.codexHome, alias, 'dir');
  expect(repo.runInProfile(alias, 'setup').status).toBe(0);
  const clean = readFileSync(guide);
  write(guide, 'local edit');
  write(join(other, 'AGENTS.md'), 'other profile');
  const before = snapshot(repo.userHome);
  const otherBefore = snapshot(other);
  const result = await interactive(
    'yes\n',
    () => {
      rmSync(alias);
      symlinkSync(other, alias, 'dir');
    },
    alias,
  );
  expect(result.preview).toContain('restore ' + guide);
  expect(result.status).toBe(1);
  expect(result.stderr).toContain(alias);
  expect(result.stdout).not.toContain('Reinstall complete');
  expect(result.writes).toBe('');
  expect(snapshot(repo.userHome)).toEqual(before);
  expect(snapshot(other)).toEqual(otherBefore);

  rmSync(alias);
  symlinkSync(repo.codexHome, alias, 'dir');
  expect(repo.runInProfile(alias, 'reinstall', '--yes').status).toBe(0);
  expect(readFileSync(guide)).toEqual(clean);
}, 10000);

it('blocks an upgrade that needs the same path as a file and a directory', () => {
  const source = join(repo.resourcesRoot, 'foundation/analysis/skills/ezra-analyze/assets/catalog');
  write(source, 'old');
  install();
  const old = join(dirname(skill), 'assets/catalog');
  rmSync(old);
  rmSync(source);
  write(join(source, 'list.txt'), 'new');
  write(skill, 'local edit');
  expectBlocked(old, /conflict/i);
  expect(existsSync(old)).toBe(false);
}, 15000);

it('blocks a linked module before treating its guides as obsolete', () => {
  const angular = join(repo.resourcesRoot, 'angular');
  write(join(angular, 'forms/knowledge/intro.md'), '---\ntitle: Forms\ndescription: Forms guide\n---\n# Intro\n');
  install();
  const installed = join(repo.codexHome, 'ezra/docs/angular/forms/intro.md');
  const original = readFileSync(installed);
  const moved = join(repo.root, 'original-angular');
  renameSync(angular, moved);
  symlinkSync(moved, angular, 'dir');
  expectBlocked(angular, /symbolic link/);
  const setup = repo.run('setup');
  expect(setup.status).toBe(1);
  expect(setup.writes).toEqual([]);
  expect(readFileSync(installed)).toEqual(original);
}, 15000);

it.each(['setup', 'reinstall'])('keeps private permissions while writing a replacement during %s', (command) => {
  install();
  write(instructions, 'Private instructions');
  chmodSync(instructions, 0o600);
  const result = repo.runWithFault(
    `
    process.umask(0o022);
    const write = fs.writeFileSync;
    fs.writeFileSync = (fd, bytes, ...args) => {
      if (typeof fd === 'number' && bytes.toString().startsWith('Private instructions')) {
        console.log('staging mode ' + (fs.fstatSync(fd).mode & 0o777).toString(8));
      }
      return write(fd, bytes, ...args);
    };
  `,
    command,
    ...(command === 'setup' ? [] : ['--yes']),
  );
  expect(result.status).toBe(0);
  expect(result.stdout).toContain('staging mode 600');
  expect(statSync(instructions).mode & 0o777).toBe(0o600);
  expect(readFileSync(instructions, 'utf8')).toContain('Private instructions\n\n<!-- ezra-ai:start -->');
});

it('keeps an untrusted manifest key out of the error', () => {
  install();
  const data = JSON.parse(readFileSync(manifest, 'utf8')) as Manifest;
  data.files['TEST_SECRET'] = digest('personal');
  write(manifest, JSON.stringify(data));
  expectBlocked(manifest, /Invalid/);
}, 15000);

it('keeps YAML warning excerpts out of name collision diagnostics', () => {
  install();
  const personal = join(repo.codexHome, 'skills/other/SKILL.md');
  write(personal, '---\nname: ezra-analyze\ndescription: !example TEST_SECRET\n---\n');
  expectBlocked(personal, /Name .*conflicts/);
}, 15000);
