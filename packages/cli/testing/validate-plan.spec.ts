import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, delimiter, dirname, join } from 'node:path';

const design = join(import.meta.dirname, '../resources/foundation/design');
const validator = join(design, 'skills/ezra-executing-plans/scripts/validate-plan.mjs');
const resolver = join(design, 'skills/ezra-writing-plans/scripts/resolve-plan-directory.mjs');
const tracker = join(import.meta.dirname, 'track-writes.mjs');
const plan = 'em-5142-import.md';
const other = 'em-51420-import.md';
const approved = '---\nstatus: approved\n---\n# Import\n';

describe('standalone plan validator', () => {
  let root: string;
  let codexHome: string;
  let project: string;

  beforeEach(() => {
    root = realpathSync(mkdtempSync(join(tmpdir(), 'ezra-plan-')));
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
      env: { ...process.env, CODEX_HOME: codexHome, PATH: [join(root, 'bin'), process.env['PATH']].join(delimiter) },
      stdio: ['ignore', 'pipe', 'pipe', 'pipe'],
    });
    if (result.error) throw result.error;
    expect(result.output[3]).toBe('');
    return { status: result.status, stdout: result.stdout.trim(), stderr: result.stderr.trim() };
  }

  function plans(cwd = project) {
    const result = run(cwd, resolver);
    expect({ status: result.status, stderr: result.stderr }).toEqual({ status: 0, stderr: '' });
    return result.stdout;
  }

  function write(path: string, text: string) {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text);
  }

  function validate(files: Record<string, string>, ...paths: string[]) {
    const directory = plans();
    for (const [name, text] of Object.entries(files)) write(join(directory, name), text);

    const result = run(project, validator, ...paths.map((path) => join(directory, path)));

    for (const [name, text] of Object.entries(files)) expect(readFileSync(join(directory, name), 'utf8')).toBe(text);
    return result;
  }

  function expectBlocked(result: ReturnType<typeof validate>, reason: RegExp | string) {
    expect(result.status).toBe(1);
    expect(result.stdout).toBe('');
    expect(result.stderr).toMatch(reason);
  }

  it('allows the explicitly selected approved plan, including a custom path with spaces', () => {
    const custom = 'docs/plans/import limits.md';
    const result = validate(
      { [custom]: '---\nstatus: approved\n---\n# Import\n', [plan]: '---\nstatus: draft\n---\n' },
      custom,
    );

    expect(result).toEqual({ status: 0, stdout: 'approved', stderr: '' });
  });

  it('finds the same plan from a Git checkout and its subdirectory', () => {
    const { status, stderr } = spawnSync('git', ['init', '--quiet'], { cwd: project, encoding: 'utf8' });
    expect({ status, stderr }).toEqual({ status: 0, stderr: '' });
    const nested = join(project, 'src', 'features');
    mkdirSync(nested, { recursive: true });
    const file = join(plans(), plan);
    write(file, approved);

    expect(plans(nested)).toBe(plans());
    expect(run(nested, validator, file)).toEqual({ status: 0, stdout: 'approved', stderr: '' });
  });

  it('falls back from a non-Git directory when git emits an earlier warning', () => {
    const expected = plans();
    const git = join(root, 'bin', 'git');
    write(
      git,
      "#!/bin/sh\nprintf '%s\\n' 'git: warning: a preceding warning' 'fatal: not a git repository' >&2\nexit 128\n",
    );
    chmodSync(git, 0o755);

    expect(plans()).toBe(expected);
  });

  it('isolates identically named checkouts and refuses executing a plan in the other checkout', () => {
    const checkout = join(root, 'other', 'catalog');
    mkdirSync(checkout, { recursive: true });
    const file = join(plans(), plan);
    write(file, approved);

    expect(plans(checkout)).not.toBe(plans());
    expectBlocked(run(checkout, validator, file), /outside this checkout/);
    expectBlocked(run(checkout, validator, file, '--confirm-project', checkout), /outside this checkout/);
    expect(readFileSync(file, 'utf8')).toBe(approved);
  });

  it('requires an explicit confirmation of the checkout for an external plan', () => {
    const file = join(root, 'external import.md');
    write(file, approved);

    expectBlocked(run(project, validator, file), /confirm the target checkout/i);
    expectBlocked(run(project, validator, file, '--confirm-project', root), /confirm the target checkout/i);
    expect(run(project, validator, file, '--confirm-project', project)).toEqual({
      status: 0,
      stdout: 'approved',
      stderr: '',
    });
  });

  it('allows resuming work with a quoted status, other metadata, a BOM and CRLF', () => {
    const result = validate(
      { [plan]: '\uFEFF---\r\nticket: EM-5142\r\nstatus: "in-progress" # paused\r\n---\r\n' },
      plan,
    );

    expect(result).toEqual({ status: 0, stdout: 'in-progress', stderr: '' });
  });

  it.each(['approved', 'in-progress'])('allows %s with a discussion slug and no saved record', (status) => {
    const result = validate({ [plan]: `---\nstatus: ${status}\nbrainstorm: ez-42-import\n---\n` }, plan);

    expect(result).toEqual({ status: 0, stdout: status, stderr: '' });
  });

  it('keeps a draft blocked even when its discussion is ready for planning', () => {
    const key = basename(plans());
    const slug = 'ez-42-import';
    const discussion = join(codexHome, 'ezra', 'brainstorms', key, `${slug}.md`);
    write(
      discussion,
      [
        '---',
        `project: ${key}`,
        `task: ${slug}`,
        'clarity: 100',
        'goal_confirmed: true',
        'behavior_confirmed: true',
        'scope_confirmed: true',
        'constraints_confirmed: true',
        'success_criteria_confirmed: true',
        'open_material_decisions: 0',
        'design_confirmed: true',
        '---',
        '',
      ].join('\n'),
    );
    const check = join(design, 'skills/ezra-brainstorming/scripts/validate-brainstorm.mjs');
    expect(run(project, check, slug)).toEqual({ status: 0, stdout: discussion, stderr: '' });

    const result = validate({ [plan]: `---\nstatus: draft\nbrainstorm: ${slug}\n---\n` }, plan);

    expectBlocked(result, /draft/i);
  });

  it('blocks a draft even when its body and a similarly named file say approved', () => {
    const result = validate(
      {
        [plan]: '---\nstatus: draft\n---\n# Import\nstatus: approved\n- [x] Approved\n',
        [other]: '---\nstatus: approved\n---\n',
      },
      plan,
    );

    expectBlocked(result, /draft/i);
  });

  it('reports completed work without allowing it to run again', () => {
    const result = validate({ [plan]: '---\nstatus: completed\n---\n' }, plan);

    expectBlocked(result, /completed/i);
  });

  it('rejects an unknown status even when it starts with approved', () => {
    const result = validate({ [plan]: '---\nstatus: approved-later\n---\n' }, plan);

    expectBlocked(result, /status/i);
  });

  it('cannot authorize a plan from a nested status', () => {
    const result = validate({ [plan]: '---\nreview:\n  status: approved\n---\n' }, plan);

    expectBlocked(result, /frontmatter/i);
  });

  it('does not read approval from a later Markdown example', () => {
    const result = validate({ [plan]: '# Import\n\n---\nstatus: approved\n---\n' }, plan);

    expectBlocked(result, /frontmatter/i);
  });

  it('rejects unclosed frontmatter', () => {
    const result = validate({ [plan]: '---\nstatus: approved\n# Import\n' }, plan);

    expectBlocked(result, /frontmatter/i);
  });

  it('rejects conflicting statuses', () => {
    const result = validate({ [plan]: '---\nstatus: approved\nstatus: draft\n---\n' }, plan);

    expectBlocked(result, /status/i);
  });

  it('does not authorize a multiline status from its first word', () => {
    const result = validate({ [plan]: '---\nstatus: approved\n  pending review\n---\n' }, plan);

    expectBlocked(result, /frontmatter|status/i);
  });

  it('stops on ambiguous frontmatter even if it contains an approval line', () => {
    const result = validate({ [plan]: '---\nnotes: [\nstatus: approved\n]\n---\n' }, plan);

    expectBlocked(result, /frontmatter/i);
  });

  it('treats a plan with no status as a draft', () => {
    const result = validate({ [plan]: '---\nticket: EM-5142\n---\n# Import\nstatus: approved\n' }, plan);

    expectBlocked(result, /missing.*status/i);
  });

  it('requires a path even when there is only one plan', () => {
    const result = validate({ [plan]: '---\nstatus: approved\n---\n' });

    expectBlocked(result, /usage/i);
  });

  it('refuses multiple paths', () => {
    const result = validate({ [plan]: '---\nstatus: approved\n---\n' }, plan, other);

    expectBlocked(result, /usage/i);
  });

  it('reports a missing file without falling back to a different plan', () => {
    const result = validate({ [other]: '---\nstatus: approved\n---\n' }, plan);

    expectBlocked(result, plan);
  });
});
