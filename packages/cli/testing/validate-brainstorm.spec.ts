import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';

const scripts = join(import.meta.dirname, '../resources/foundation/design/skills/ezra-writing-plans/scripts');
const validator = join(scripts, 'validate-brainstorm.mjs');
const resolver = join(scripts, 'resolve-plan-directory.mjs');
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

  function plans(cwd = project) {
    const result = run(cwd, resolver);
    expect({ status: result.status, stderr: result.stderr }).toEqual({ status: 0, stderr: '' });
    return result.stdout;
  }

  function document(directory: string, overrides?: Record<string, string | number | boolean>) {
    const metadata = {
      project: basename(directory),
      task,
      clarity: 80,
      goal_confirmed: true,
      behavior_confirmed: true,
      scope_confirmed: true,
      constraints_confirmed: true,
      success_criteria_confirmed: false,
      open_material_decisions: 0,
      design_confirmed: true,
      ...overrides,
    };
    const header = Object.entries(metadata).map(([key, value]) => `${key}: ${value}`);
    return ['---', ...header, '---', '# CSV import', ''].join('\n');
  }

  function write(directory: string, content: string, slug = task) {
    const file = join(directory, 'brainstorms', `${slug}.md`);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, content);
    return file;
  }

  function expectBlocked(result: ReturnType<typeof run>, reason: RegExp) {
    expect(result.status).toBe(1);
    expect(result.stdout).toBe('');
    expect(result.stderr).toMatch(reason);
  }

  it('prints the exact file at 80% clarity with confirmed design and no material decisions open', () => {
    const directory = plans();
    const content = document(directory);
    const file = write(directory, content);

    expect(run(project, validator, task)).toEqual({ status: 0, stdout: file, stderr: '' });
    expect(readFileSync(file, 'utf8')).toBe(content);
  });

  it('blocks an evidenced clarity score below 80%', () => {
    const directory = plans();
    write(directory, document(directory, { clarity: 60, behavior_confirmed: false }));

    expectBlocked(run(project, validator, task), /60%.*at least 80%/);
  });

  it('blocks open material decisions even with full clarity', () => {
    const directory = plans();
    write(
      directory,
      document(directory, { clarity: 100, success_criteria_confirmed: true, open_material_decisions: 2 }),
    );

    expectBlocked(run(project, validator, task), /2 open material decisions/);
  });

  it('blocks a draft whose design the developer has not confirmed', () => {
    const directory = plans();
    write(directory, document(directory, { design_confirmed: false }));

    expectBlocked(run(project, validator, task), /developer.s confirmation/);
  });

  it('blocks a reported clarity score that exceeds the confirmed areas', () => {
    const directory = plans();
    write(directory, document(directory, { behavior_confirmed: false }));

    expectBlocked(run(project, validator, task), /80%.*confirmed areas give 60%/);
  });

  it('requires clarity to be a plain integer', () => {
    const directory = plans();
    write(directory, document(directory, { clarity: '80.0' }));

    expectBlocked(run(project, validator, task), /clarity to be an integer/);
  });

  it('rejects non-boolean confirmation metadata', () => {
    const directory = plans();
    write(directory, document(directory, { scope_confirmed: 'yes' }));

    expectBlocked(run(project, validator, task), /true or false.*scope_confirmed/);
  });

  it('reports the missing record without reading a similarly named task', () => {
    const directory = plans();
    write(directory, document(directory, { task: otherTask }), otherTask);

    expectBlocked(run(project, validator, task), /No brainstorm for "em-5142-import"/);
  });

  it('rejects a record copied from another checkout with the same directory name', () => {
    const checkout = join(root, 'other', 'catalog');
    mkdirSync(checkout, { recursive: true });
    write(plans(), document(plans(checkout)));

    expectBlocked(run(project, validator, task), /Brainstorm project must match this checkout/);
  });

  it('rejects a task in frontmatter that differs from the requested task', () => {
    const directory = plans();
    write(directory, document(directory, { task: otherTask }));

    expectBlocked(run(project, validator, task), /Brainstorm task must match "em-5142-import"/);
  });

  it('rejects a symlink to a different brainstorm file even with matching metadata', () => {
    const directory = plans();
    const otherFile = write(directory, document(directory), otherTask);
    symlinkSync(otherFile, join(directory, 'brainstorms', `${task}.md`));

    expectBlocked(run(project, validator, task), /Expected a regular brainstorm file/);
  });

  it('supports a canonical plans root reached through a symlink', () => {
    const directory = plans();
    const alternatePlans = join(root, 'saved-plans');
    mkdirSync(alternatePlans);
    mkdirSync(dirname(dirname(directory)), { recursive: true });
    symlinkSync(alternatePlans, dirname(directory), 'junction');
    const file = write(directory, document(directory));

    expect(run(project, validator, task)).toEqual({ status: 0, stdout: realpathSync(file), stderr: '' });
  });

  it('rejects duplicate frontmatter values even if both would pass', () => {
    const directory = plans();
    const content = document(directory).replace('clarity: 80', 'clarity: 80\nclarity: 80');
    write(directory, content);

    expectBlocked(run(project, validator, task), /Duplicate.*clarity/);
  });

  it('rejects structured metadata in the opening frontmatter', () => {
    const directory = plans();
    const content = document(directory).replace('behavior_confirmed: true', 'behavior_confirmed:\n  - true');
    write(directory, content);

    expectBlocked(run(project, validator, task), /Invalid brainstorm frontmatter/);
  });

  it('ignores a confirmation that appears only in the Markdown body', () => {
    const directory = plans();
    const content = document(directory).replace('design_confirmed: true\n', '') + '\ndesign_confirmed: true\n';
    write(directory, content);

    expectBlocked(run(project, validator, task), /Missing.*design_confirmed/);
  });

  it('rejects metadata in a later Markdown example', () => {
    const directory = plans();
    write(directory, '# Example\n\n' + document(directory));

    expectBlocked(run(project, validator, task), /Missing or incomplete brainstorm frontmatter/);
  });

  it('rejects a task selector containing a path', () => {
    expectBlocked(run(project, validator, `../${task}`), /Usage:.*<task-slug>/);
  });

  it('reads a BOM and CRLF record from a Git checkout subdirectory', () => {
    const result = spawnSync('git', ['init', '--quiet'], { cwd: project, encoding: 'utf8' });
    expect({ status: result.status, stderr: result.stderr }).toEqual({ status: 0, stderr: '' });
    const subdirectory = join(project, 'src', 'features');
    mkdirSync(subdirectory, { recursive: true });
    const directory = plans();
    const file = write(directory, '\uFEFF' + document(directory).replaceAll('\n', '\r\n'));

    expect(run(subdirectory, validator, task)).toEqual({ status: 0, stdout: file, stderr: '' });
  });
});
