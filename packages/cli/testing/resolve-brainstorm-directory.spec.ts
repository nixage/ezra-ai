import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const skills = join(import.meta.dirname, '../resources/foundation/design/skills');
const resolver = join(skills, 'ezra-brainstorming/scripts/resolve-brainstorm-directory.mjs');
const plans = join(skills, 'ezra-writing-plans/scripts/resolve-plan-directory.mjs');
const tracker = join(import.meta.dirname, 'track-writes.mjs');

describe('standalone brainstorm directory resolver', () => {
  let home: string;

  beforeEach(() => {
    home = realpathSync(mkdtempSync(join(tmpdir(), 'ezra profile ')));
  });

  afterEach(() => {
    rmSync(home, { recursive: true, force: true });
  });

  function run(cwd: string, args: string[], env: NodeJS.ProcessEnv = {}) {
    const result = spawnSync(process.execPath, ['--import', tracker, ...args], {
      cwd,
      encoding: 'utf8',
      env: { ...process.env, HOME: home, USERPROFILE: home, CODEX_HOME: undefined, ...env },
      stdio: ['ignore', 'pipe', 'pipe', 'pipe'],
    });
    if (result.error) throw result.error;
    expect(result.output[3]).toBe('');
    return { status: result.status, stdout: result.stdout.trim(), stderr: result.stderr.trim() };
  }

  it('uses the same checkout key as plans from any subdirectory and isolates same-name checkouts', () => {
    const profile = join(home, 'separate profile');
    for (const parent of ['one', 'two']) {
      const checkout = join(home, parent, 'catalog');
      const nested = join(checkout, 'src');
      mkdirSync(nested, { recursive: true });
      execFileSync('git', ['init', '--quiet'], { cwd: checkout });
      const key = 'catalog-' + createHash('sha256').update(checkout).digest('hex').slice(0, 16);

      for (const cwd of [checkout, nested]) {
        expect(run(cwd, [resolver], { CODEX_HOME: profile })).toEqual({
          status: 0,
          stdout: join(profile, 'ezra', 'brainstorms', key),
          stderr: '',
        });
        expect(run(cwd, [plans], { CODEX_HOME: profile })).toEqual({
          status: 0,
          stdout: join(profile, 'ezra', 'plans', key),
          stderr: '',
        });
      }
    }
    expect(existsSync(profile)).toBe(false);
  });

  it('uses the default profile and the sanitized 50-character cwd name outside Git', () => {
    const cwd = join(home, 'my ' + 'x'.repeat(60));
    mkdirSync(cwd);
    const key = 'my-' + 'x'.repeat(47) + '-' + createHash('sha256').update(cwd).digest('hex').slice(0, 16);
    const profile = join(home, '.codex', 'ezra');

    expect(run(cwd, [resolver])).toEqual({ status: 0, stdout: join(profile, 'brainstorms', key), stderr: '' });
    expect(run(cwd, [plans])).toEqual({ status: 0, stdout: join(profile, 'plans', key), stderr: '' });
  });

  it('canonicalizes an existing profile when imported without running the CLI', () => {
    const profile = join(home, 'profile');
    symlinkSync(home, profile, 'junction');
    const code = `import {resolveBrainstormDirectory} from ${JSON.stringify(pathToFileURL(resolver).href)};
      console.log(resolveBrainstormDirectory({cwd: process.cwd(), codexHome: process.env.CODEX_HOME}));`;

    const result = run(home, ['--input-type=module', '--eval', code, 'extra'], { CODEX_HOME: profile });

    const key =
      basename(home).replaceAll(' ', '-') + '-' + createHash('sha256').update(home).digest('hex').slice(0, 16);
    expect(result).toEqual({ status: 0, stdout: join(home, 'ezra', 'brainstorms', key), stderr: '' });
  });

  it('rejects extra arguments', () => {
    const result = run(home, [resolver, 'other']);

    expect(result.status).toBe(1);
    expect(result.stdout).toBe('');
    expect(result.stderr).toMatch(/Usage:/);
  });

  it('reports an unavailable Git executable instead of assuming a non-Git directory', () => {
    const result = run(home, [resolver], { PATH: join(home, 'missing') });

    expect(result.status).toBe(1);
    expect(result.stdout).toBe('');
    expect(result.stderr).toMatch(/git.*ENOENT/);
  });
});
