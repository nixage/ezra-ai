import { execFileSync, spawnSync } from 'node:child_process';
import {
  cpSync,
  linkSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';

import { readyBrainstorm } from './brainstorm-fixture.mjs';

const scripts = join(import.meta.dirname, '../resources/foundation/design/skills/ezra-brainstorming/scripts');
const validator = join(scripts, 'validate-brainstorm.mjs');
const resolver = join(scripts, 'resolve-brainstorm-directory.mjs');
const tracker = join(import.meta.dirname, 'track-writes.mjs');
const task = 'em-5142-import';
const otherTask = 'em-51420-import';

describe('standalone brainstorm validator', () => {
  let root: string;
  let codexHome: string;
  let project: string;

  beforeEach(() => {
    root = realpathSync(mkdtempSync(join(tmpdir(), 'ezra-brainstorm-')));
    codexHome = join(root, 'profile');
    project = join(root, 'catalog');
    mkdirSync(project);
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  function run(cwd: string, script: string, ...args: string[]) {
    const result = spawnSync(process.execPath, ['--import', tracker, script, ...args], {
      cwd,
      encoding: 'utf8',
      env: { ...process.env, CODEX_HOME: codexHome },
      stdio: ['ignore', 'pipe', 'pipe', 'pipe'],
    });
    if (result.error) throw result.error;
    expect(result.output[3]).toBe('');
    return { status: result.status, stdout: result.stdout.trim(), stderr: result.stderr.trim() };
  }

  function brainstorms(cwd = project) {
    const result = run(cwd, resolver);
    expect({ status: result.status, stderr: result.stderr }).toEqual({ status: 0, stderr: '' });
    expect(dirname(result.stdout)).toBe(join(codexHome, 'ezra', 'brainstorms'));
    return result.stdout;
  }

  function document(directory: string, overrides: Record<string, string | number | boolean> = {}) {
    let content = readyBrainstorm(basename(directory), task);
    for (const [key, value] of Object.entries(overrides)) {
      content = content.replace(new RegExp(`^${key}: .+$`, 'm'), `${key}: ${value}`);
    }
    return content;
  }

  function write(directory: string, content: string, slug = task) {
    const file = join(directory, `${slug}.md`);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, content);
    return file;
  }

  function expectBlocked(result: ReturnType<typeof run>, reason: RegExp) {
    expect(result.status).toBe(1);
    expect(result.stdout).toBe('');
    expect(result.stderr).toMatch(reason);
  }

  it('rejects the old 80% record with unconfirmed success criteria without overwriting it', () => {
    const directory = brainstorms();
    const original = [
      '---',
      `project: ${basename(directory)}`,
      `task: ${task}`,
      'clarity: 80',
      'goal_confirmed: true',
      'behavior_confirmed: true',
      'scope_confirmed: true',
      'constraints_confirmed: true',
      'success_criteria_confirmed: false',
      'open_material_decisions: 0',
      'design_confirmed: true',
      '---',
      '',
    ].join('\n');
    const file = write(directory, original);
    expectBlocked(run(project, validator, task), /legacy.*different slug/i);
    expectBlocked(run(project, validator, task, '--context'), /legacy.*different slug/i);
    expect(readFileSync(file, 'utf8')).toBe(original);
  });

  it('prints the exact path for a complete discussion with evidence beyond a thematic break', () => {
    const directory = brainstorms();
    const content =
      document(directory, { criterion_architecture: 'delegated', criterion_migration: 'not-applicable' })
        .replace('---\n# CSV import', 'criterion_extra_retry: confirmed\n---\n# CSV import\n\n---\n')
        .replace(
          'Source: Import specification, architecture',
          'Delegation: Developer granted internal architecture\nChoice: Separate parser',
        )
        .replace('Source: Import specification, migration', 'Reason: No stored records') +
      '## criterion_extra_retry\nSource: Developer chose to skip duplicates\n';
    const file = write(directory, content);
    expect(run(project, validator, task)).toEqual({ status: 0, stdout: file, stderr: '' });
  });

  it.each([
    [{ criterion_success_criteria: 'unknown' }, /criterion_success_criteria/],
    [{ criterion_security: 'assumed' }, /criterion_security/],
    [{ open_material_decisions: 1 }, /1 open material/],
    [{ design_confirmed: false }, /confirmation/],
  ] as const)('allows unfinished %j only as context', (fields, reason) => {
    const directory = brainstorms();
    const file = write(directory, document(directory, fields));
    expectBlocked(run(project, validator, task), reason);
    expect(run(project, validator, task, '--context')).toEqual({ status: 0, stdout: file, stderr: '' });
  });

  it.each([
    ['confirmed', 'Source:   ', 'Source'],
    ['confirmed', '```md\nSource: Only an example\n```', 'Source'],
    ['confirmed', 'Source: <!-- draft --> <!-- TBD -->', 'Source'],
    ['confirmed', '   # Appendix\nSource: Another decision', 'Source'],
    ['delegated', 'Choice: Use a service', 'Delegation'],
    ['delegated', 'Delegation: Internal architecture', 'Choice'],
    ['delegated', 'Delegation: Internal\n  ## Appendix\nChoice: Other', 'Choice'],
    ['delegated', 'Delegation: Internal\n<!--\nChoice: Old\n-->', 'Choice'],
    ['delegated', 'Delegation: Internal\nChoice: <!-- TBD -->', 'Choice'],
    ['not-applicable', 'Reason: ', 'Reason'],
    ['not-applicable', 'Reason: <!-- obsolete\nexplanation -->', 'Reason'],
  ])('requires visible evidence in the matching %s section (case %#)', (status, evidence, missing) => {
    const directory = brainstorms();
    const content = document(directory, { criterion_architecture: status })
      .replace('Source: Import specification, architecture', evidence)
      .replace(
        '## criterion_ownership',
        '## criterion_ownership\nChoice: Parser\nDelegation: Ownership\nReason: Unchanged',
      );
    const file = write(directory, content);
    expectBlocked(run(project, validator, task), new RegExp(`Missing ${missing} for "criterion_architecture"`));
    expect(run(project, validator, task, '--context')).toEqual({ status: 0, stdout: file, stderr: '' });
  });

  it('keeps visible evidence after a fence marker in a comment and a comment marker in a code block', () => {
    const directory = brainstorms();
    const content = document(directory).replace(
      '## criterion_goal\nSource: Import specification, goal',
      [
        '  ##\tcriterion_goal ##',
        '<!--',
        '```',
        '## criterion_goal',
        '-->',
        '~~~',
        '<!--',
        '~~~',
        'Source: <!-- draft --> Developer',
      ].join('\n'),
    );
    const file = write(directory, content);
    expect(run(project, validator, task)).toEqual({ status: 0, stdout: file, stderr: '' });
  });

  it.each([
    '## criterion_extra_retry',
    '##  criterion_extra_retry',
    '  ## criterion_extra_retry',
    '## criterion_extra_retry ##',
  ])('keeps a question without a status open for heading "%s"', (heading) => {
    const directory = brainstorms();
    const file = write(directory, document(directory) + `${heading}\nHow should retries behave?\n`);
    expectBlocked(run(project, validator, task), /Missing status for "criterion_extra_retry"/);
    expect(run(project, validator, task, '--context')).toEqual({ status: 0, stdout: file, stderr: '' });
  });

  it('rejects conflicting copies of a criterion section', () => {
    const directory = brainstorms();
    write(directory, document(directory) + '## criterion_goal\nSource: Different goal\n');
    expectBlocked(run(project, validator, task), /Duplicate.*criterion_goal/);
  });

  it.each([
    ['assumed', /Resolve "criterion_extra_retry" \(assumed\)/],
    ['unknown', /Resolve "criterion_extra_retry" \(unknown\)/],
    ['confirmed', null],
  ] as const)('checks status %s on a task-specific question with evidence', (status, reason) => {
    const directory = brainstorms();
    const content =
      document(directory).replace('---\n# CSV import', `criterion_extra_retry: ${status}\n---\n# CSV import`) +
      '## criterion_extra_retry\nSource: Import specification\nReason: Skip saved IDs to prevent duplicates.\n';
    const file = write(directory, content);
    const result = run(project, validator, task);
    if (reason) expectBlocked(result, reason);
    else expect(result).toEqual({ status: 0, stdout: file, stderr: '' });
    expect(run(project, validator, task, '--context')).toEqual({ status: 0, stdout: file, stderr: '' });
  });

  it('requires a source for a confirmed task-specific question', () => {
    const directory = brainstorms();
    const content = document(directory).replace(
      '---\n# CSV import',
      'criterion_extra_retry: confirmed\n---\n# CSV import',
    );
    const file = write(directory, content + '## criterion_extra_retry\nSkip saved IDs.\n');
    expectBlocked(run(project, validator, task), /Missing Source for "criterion_extra_retry"/);
    expect(run(project, validator, task, '--context')).toEqual({ status: 0, stdout: file, stderr: '' });
  });

  it.each([
    ['criterion_goal: confirmed', '', /Missing.*criterion_goal/],
    ['criterion_ux: confirmed', '', /Missing.*criterion_ux/],
    ['criterion_goal: confirmed', 'criterion_goal: confirmed\ncriterion_goall: confirmed', /Invalid brainstorm/],
    ['criterion_goal: confirmed', 'criterion_goal: not-applicable', /criterion_goal/],
    ['schema_version: 2', '', /schema_version/],
  ] as const)('rejects invalid schema edits to %s in both modes (case %#)', (before, after, reason) => {
    const directory = brainstorms();
    write(directory, document(directory).replace(before, after));
    expectBlocked(run(project, validator, task), reason);
    expectBlocked(run(project, validator, task, '--context'), reason);
  });

  it('reports the missing record without reading a similarly named task', () => {
    const directory = brainstorms();
    write(directory, document(directory, { task: otherTask }), otherTask);

    expectBlocked(run(project, validator, task), /No brainstorm for "em-5142-import"/);
  });

  it('rejects a record copied from another checkout with the same directory name', () => {
    const checkout = join(root, 'other', 'catalog');
    mkdirSync(checkout, { recursive: true });
    write(brainstorms(), document(brainstorms(checkout)));

    expectBlocked(run(project, validator, task), /Brainstorm project must match this checkout/);
  });

  it('rejects a task in frontmatter that differs from the requested task', () => {
    const directory = brainstorms();
    write(directory, document(directory, { task: otherTask }));

    expectBlocked(run(project, validator, task), /Brainstorm task must match "em-5142-import"/);
  });

  it('rejects a symlink to a different brainstorm file even with matching metadata', () => {
    const directory = brainstorms();
    const otherFile = write(directory, document(directory), otherTask);
    symlinkSync(otherFile, join(directory, `${task}.md`));

    expectBlocked(run(project, validator, task), /Expected a regular brainstorm file/);
  });

  it('refuses a hard link to a legacy record in both modes', () => {
    const directory = brainstorms();
    const legacy = join(codexHome, 'ezra', 'plans', basename(directory), 'brainstorms');
    const old = write(legacy, document(directory));
    mkdirSync(directory, { recursive: true });
    linkSync(old, join(directory, `${task}.md`));

    expectBlocked(run(project, validator, task), /regular brainstorm file/);
    expectBlocked(run(project, validator, task, '--context'), /regular brainstorm file/);
  });

  it('supports a canonical brainstorm root reached through a symlink', () => {
    const directory = brainstorms();
    const alternateRoot = join(root, 'saved-brainstorms');
    mkdirSync(alternateRoot);
    mkdirSync(dirname(dirname(directory)), { recursive: true });
    symlinkSync(alternateRoot, dirname(directory), 'junction');
    const file = write(directory, document(directory));

    const expected = { status: 0, stdout: realpathSync(file), stderr: '' };
    expect(run(project, validator, task)).toEqual(expected);
    expect(run(project, validator, task, '--context')).toEqual(expected);
  });

  it('rejects duplicate frontmatter values even if both would pass', () => {
    const directory = brainstorms();
    const content = document(directory).replace(
      'criterion_goal: confirmed',
      'criterion_goal: confirmed\ncriterion_goal: confirmed',
    );
    write(directory, content);

    expectBlocked(run(project, validator, task), /Duplicate.*criterion_goal/);
  });

  it('rejects structured metadata in the opening frontmatter', () => {
    const directory = brainstorms();
    const content = document(directory).replace('criterion_goal: confirmed', 'criterion_goal:\n  - confirmed');
    write(directory, content);

    expectBlocked(run(project, validator, task), /Invalid brainstorm frontmatter/);
  });

  it('ignores a confirmation that appears only in the Markdown body', () => {
    const directory = brainstorms();
    const content = document(directory).replace('design_confirmed: true\n', '') + '\ndesign_confirmed: true\n';
    write(directory, content);

    expectBlocked(run(project, validator, task), /Missing.*design_confirmed/);
  });

  it('rejects metadata in a later Markdown example', () => {
    const directory = brainstorms();
    write(directory, '# Example\n\n' + document(directory));

    expectBlocked(run(project, validator, task), /Missing or incomplete brainstorm frontmatter/);
  });

  it.each([[`../${task}`], [task, '--other'], [task, '--context', 'extra'], ['--context', task]])(
    'rejects invalid arguments starting with %s (case %#)',
    (...args) => {
      expectBlocked(run(project, validator, ...args), /Usage:.*<task-slug>/);
    },
  );

  it.each([
    [{ design_confirmed: 'yes' }, /true or false.*design_confirmed/],
    [{ open_material_decisions: -1 }, /nonnegative integer/],
    [{ criterion_goal: 'yes' }, /criterion_goal/],
    [{ schema_version: 3 }, /schema_version/],
    [{ project: 'other' }, /project must match/],
    [{ task: 'other' }, /task must match/],
  ] as const)('checks metadata in both modes for %j', (fields, reason) => {
    const directory = brainstorms();
    write(directory, document(directory, fields));
    expectBlocked(run(project, validator, task), reason);
    expectBlocked(run(project, validator, task, '--context'), reason);
  });

  it('distinguishes an absent record from an invalid one and ignores ready legacy records', () => {
    const directory = brainstorms();
    const file = join(directory, `${task}.md`);
    const missing = {
      status: 2,
      stdout: '',
      stderr: `No brainstorm for "em-5142-import" at "${file}". Continue brainstorming first.`,
    };
    expect(run(project, validator, task, '--context')).toEqual(missing);

    const legacy = join(codexHome, 'ezra', 'plans', basename(directory), 'brainstorms');
    const original = document(directory);
    const old = write(legacy, original);
    mkdirSync(directory, { recursive: true });

    expectBlocked(run(project, validator, task), /No brainstorm/);
    expect(run(project, validator, task, '--context')).toEqual(missing);

    write(directory, document(directory, { design_confirmed: false }));
    expectBlocked(run(project, validator, task), /confirmation/);
    expect(run(project, validator, task, '--context')).toEqual({ status: 0, stdout: file, stderr: '' });
    expect(readFileSync(old, 'utf8')).toBe(original);
  });

  it('refuses a redirected project directory for existing and missing tasks', () => {
    const directory = brainstorms();
    const legacy = join(codexHome, 'ezra', 'plans', basename(directory), 'brainstorms');
    write(legacy, document(directory));
    mkdirSync(dirname(directory), { recursive: true });
    symlinkSync(legacy, directory, 'junction');

    for (const slug of [task, otherTask]) {
      expectBlocked(run(project, validator, slug), /directory/);
      expectBlocked(run(project, validator, slug, '--context'), /directory/);
    }
  });

  it.each(['root', 'project', 'file'])('refuses a dangling %s link before creation', (component) => {
    const directory = brainstorms();
    const target =
      component === 'root' ? dirname(directory) : component === 'project' ? directory : join(directory, `${task}.md`);
    mkdirSync(dirname(target), { recursive: true });
    symlinkSync(join(root, 'missing'), target);

    expectBlocked(run(project, validator, task), /.+/);
    expectBlocked(run(project, validator, task, '--context'), /.+/);
  });

  it('refuses creation under a broken profile symlink', () => {
    symlinkSync(join(root, 'missing'), codexHome);

    expectBlocked(run(project, validator, task, '--context'), /ENOENT/);
  });

  it('keeps discussions usable when an unrelated plans symlink is dangling', () => {
    const directory = brainstorms();
    const slug = 'ez-42-import';
    const file = write(directory, document(directory, { task: slug }), slug);
    symlinkSync(join(root, 'offline'), join(codexHome, 'ezra', 'plans'), 'junction');

    const ready = { status: 0, stdout: file, stderr: '' };
    expect(run(project, validator, slug)).toEqual(ready);
    expect(run(project, validator, slug, '--context')).toEqual(ready);
    expectBlocked(run(project, validator, 'ez-43-export'), /No brainstorm for "ez-43-export"/);
    const absent = run(project, validator, 'ez-43-export', '--context');
    expect(absent.status).toBe(2);
    expect(absent.stdout).toBe('');
    expect(absent.stderr).toContain(join(directory, 'ez-43-export.md'));
  });

  it('rejects existing and new tasks when the plans root points to the brainstorm project directory', () => {
    const directory = brainstorms();
    write(directory, document(directory, { task: 'ez-42-import' }), 'ez-42-import');
    symlinkSync(directory, join(codexHome, 'ezra', 'plans'), 'junction');

    for (const slug of ['ez-42-import', 'ez-43-export']) {
      expectBlocked(run(project, validator, slug), /outside the plans tree/);
      expectBlocked(run(project, validator, slug, '--context'), /outside the plans tree/);
    }
  });

  it('rejects a root inside the canonical plans tree before looking for a record', () => {
    const directory = brainstorms();
    const plans = join(codexHome, 'ezra', 'plans');
    const storage = join(root, 'storage');
    mkdirSync(dirname(plans), { recursive: true });
    mkdirSync(join(storage, 'archive'), { recursive: true });
    symlinkSync(storage, plans, 'junction');
    symlinkSync(join(storage, 'archive'), dirname(directory), 'junction');

    expectBlocked(run(project, validator, task), /plans/);
    expectBlocked(run(project, validator, task, '--context'), /plans/);
  });

  it('does not treat a directory at the record path as a missing file', () => {
    mkdirSync(join(brainstorms(), `${task}.md`), { recursive: true });

    expectBlocked(run(project, validator, task), /regular brainstorm file/);
    expectBlocked(run(project, validator, task, '--context'), /regular brainstorm file/);
  });

  it('reopens its own template in an isolated copy of the skill from a nested checkout directory', () => {
    const skill = join(root, 'ezra-brainstorming');
    cpSync(dirname(scripts), skill, { recursive: true });
    const resolve = join(skill, 'scripts/resolve-brainstorm-directory.mjs');
    const check = join(skill, 'scripts/validate-brainstorm.mjs');
    execFileSync('git', ['init', '--quiet'], { cwd: project });
    const nested = join(project, 'src');
    mkdirSync(nested);
    const directory = run(project, resolve).stdout;
    expect(dirname(directory)).toBe(join(codexHome, 'ezra', 'brainstorms'));
    const content = readFileSync(join(skill, 'assets/brainstorm.md'), 'utf8')
      .replace('replace-with-project-key', basename(directory))
      .replace('replace-with-task-slug', 'em-5142-import')
      .replace('[Task title]', 'CSV import');
    const file = write(directory, content, 'em-5142-import');

    expect(run(nested, resolve)).toEqual({ status: 0, stdout: directory, stderr: '' });
    const result = run(nested, check, 'em-5142-import', '--context');
    expect(result).toEqual({ status: 0, stdout: file, stderr: '' });
    expect(readFileSync(result.stdout, 'utf8')).toBe(content);
  });

  it('reads a BOM and CRLF record from a Git checkout subdirectory', () => {
    const result = spawnSync('git', ['init', '--quiet'], { cwd: project, encoding: 'utf8' });
    expect({ status: result.status, stderr: result.stderr }).toEqual({ status: 0, stderr: '' });
    const subdirectory = join(project, 'src', 'features');
    mkdirSync(subdirectory, { recursive: true });
    const directory = brainstorms();
    const file = write(directory, '\uFEFF' + document(directory).replaceAll('\n', '\r\n'));

    expect(run(subdirectory, validator, task)).toEqual({ status: 0, stdout: file, stderr: '' });
  });
});
