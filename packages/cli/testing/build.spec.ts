import { execFile, execFileSync } from 'node:child_process';
import {
  copyFileSync,
  cpSync,
  createReadStream,
  existsSync,
  globSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { promisify } from 'node:util';

import workspace from '../../../package.json' with { type: 'json' };
import lock from '../../../package-lock.json' with { type: 'json' };
import toolkit from '../package.json' with { type: 'json' };
import { readyBrainstorm } from './brainstorm-fixture.mjs';

const packageRoot = dirname(import.meta.dirname);
const workspaceRoot = join(packageRoot, '../..');

function readManifest(directory: string) {
  return JSON.parse(readFileSync(join(directory, 'package.json'), 'utf8')) as { name: string; version: string };
}

function installedArtifacts(name: string, sandbox: string) {
  const entries = new Map<string, { manifest: ReturnType<typeof readManifest>; archive: string }>();
  for (const path of Object.keys(lock.packages)) {
    const suffix = `node_modules/${name}`;
    if (path !== suffix && !path.endsWith(`/${suffix}`)) continue;
    const source = join(workspaceRoot, path);
    if (!existsSync(join(source, 'package.json'))) continue;
    const manifest = readManifest(source);
    if (entries.has(manifest.version)) continue;
    const stage = mkdtempSync(join(sandbox, 'dependency-'));
    cpSync(source, join(stage, 'package'), {
      recursive: true,
      filter: (file) => file !== join(source, 'node_modules'),
    });
    const archive = `${stage}.tgz`;
    execFileSync('tar', ['-czf', archive, '-C', stage, 'package']);
    entries.set(manifest.version, { manifest, archive });
  }
  return [...entries.values()];
}

function sourceFiles(directory: string, pattern: string) {
  return globSync(pattern, { cwd: directory, withFileTypes: true })
    .filter((file) => file.isFile() && !/\.spec\.(ts|mjs)$/.test(file.name))
    .map((file) => relative(directory, join(file.parentPath, file.name)).replaceAll(sep, '/'))
    .sort();
}

it('keeps symbolic links out of the CLI and resource sources', () => {
  const sources = globSync(['bin/**', 'resources/**'], { cwd: packageRoot, withFileTypes: true });

  expect(sources.filter((file) => file.isSymbolicLink())).toEqual([]);
});

describe('build:packages:all', () => {
  let sandbox: string;
  let root: string;
  let dist: string;

  function writeSource(path: string, content: string) {
    const file = join(root, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, content);
  }

  function build() {
    execFileSync('npm', ['run', 'build:packages:all'], {
      cwd: root,
      env: { ...process.env, NX_DAEMON: 'false', FORCE_COLOR: undefined, NO_COLOR: '1' },
    });
  }

  function builtFiles(directory = dist) {
    return readdirSync(directory, { recursive: true, withFileTypes: true })
      .filter((file) => !file.isDirectory())
      .map((file) => relative(directory, join(file.parentPath, file.name)).replaceAll(sep, '/'))
      .sort();
  }

  beforeEach(() => {
    sandbox = realpathSync(mkdtempSync(join(tmpdir(), 'ezra-ai-build-')));
    root = join(sandbox, 'workspace');
    mkdirSync(root);
    dist = join(root, 'dist');
    symlinkSync(join(workspaceRoot, 'node_modules'), join(root, 'node_modules'), 'junction');
    writeSource('nx.json', JSON.stringify({ analytics: false }));
    copyFileSync(join(workspaceRoot, 'README.md'), join(root, 'README.md'));
    copyFileSync(join(workspaceRoot, 'LICENSE'), join(root, 'LICENSE'));
    writeSource('package.json', JSON.stringify({ private: true, scripts: workspace.scripts }));
    writeSource('packages/cli/package.json', JSON.stringify(toolkit));
    copyFileSync(join(packageRoot, 'project.json'), join(root, 'packages/cli/project.json'));
    writeSource('packages/cli/bin/index.mjs', '#!/usr/bin/env node');
    writeSource('packages/cli/resources/foundation/templates/global-index.md.hbs', '# Documentation');
  });

  afterEach(() => {
    rmSync(sandbox, { recursive: true, force: true });
  });

  it('installs the CLI and its bundled resources from one archive', async () => {
    cpSync(join(packageRoot, 'bin'), join(root, 'packages/cli/bin'), { recursive: true });
    cpSync(join(packageRoot, 'resources'), join(root, 'packages/cli/resources'), { recursive: true });
    build();

    const cwd = join(sandbox, 'empty-workdir');
    const prefix = join(sandbox, 'prefix');
    const profile = join(sandbox, 'profile');
    const userHome = join(sandbox, 'home');
    mkdirSync(cwd);
    mkdirSync(userHome);
    const userconfig = join(sandbox, 'user.npmrc');
    const globalconfig = join(sandbox, 'global.npmrc');
    writeFileSync(userconfig, '');
    writeFileSync(globalconfig, '');
    const env = {
      ...process.env,
      FORCE_COLOR: undefined,
      NO_COLOR: '1',
      NODE_PATH: undefined,
      npm_config_cache: join(sandbox, 'cache'),
      npm_config_userconfig: userconfig,
      npm_config_globalconfig: globalconfig,
    };
    const packageDir = join(dist, 'ezra-ai-cli');
    const manifest = readManifest(packageDir);
    const archive = execFileSync('npm', ['pack', '--silent', '--ignore-scripts', '--pack-destination', sandbox], {
      cwd: packageDir,
      encoding: 'utf8',
      env,
    }).trim();
    const archives = new Map([[manifest.name, [{ manifest, archive: join(sandbox, archive) }]]]);
    const requestedPackages = new Set<string>();
    const server = createServer((request, response) => {
      const path = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname);
      try {
        if (path.startsWith('/tarballs/')) {
          const archive = [...archives.values()]
            .flat()
            .find((entry) => entry.archive === join(sandbox, path.slice(10)));
          if (archive) {
            createReadStream(archive.archive).pipe(response);
            return;
          }
        } else {
          const name = path.slice(1);
          requestedPackages.add(name);
          let entries = archives.get(name);
          if (!entries) {
            // Serve third-party dependencies from the installed workspace so the fixture can run offline.
            entries = installedArtifacts(name, sandbox);
            archives.set(name, entries);
          }
          const latest = entries[0]?.manifest.version;
          if (latest) {
            response.setHeader('Content-Type', 'application/json');
            response.end(
              JSON.stringify({
                name,
                'dist-tags': { latest },
                versions: Object.fromEntries(
                  entries.map(({ manifest, archive }) => [
                    manifest.version,
                    {
                      ...manifest,
                      dist: { tarball: `http://${request.headers.host}/tarballs/${archive.slice(sandbox.length + 1)}` },
                    },
                  ]),
                ),
              }),
            );
            return;
          }
        }
        response.writeHead(404).end();
      } catch (error) {
        response.writeHead(500).end(String(error));
      }
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Expected a local npm registry port.');
    try {
      await promisify(execFile)(
        'npm',
        [
          'install',
          '-g',
          '--prefix',
          prefix,
          '--registry',
          `http://127.0.0.1:${address.port}`,
          '--ignore-scripts',
          '--no-audit',
          '--no-fund',
          `${toolkit.name}@${toolkit.version}`,
        ],
        { cwd, env, timeout: 20000 },
      );
    } finally {
      await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
    }

    const installedCli = join(prefix, 'lib/node_modules', toolkit.name);
    const profileOptions = { cwd, env: { ...env, HOME: userHome, CODEX_HOME: profile }, encoding: 'utf8' as const };
    const cli = (...args: string[]) => execFileSync(join(prefix, 'bin/ezra-ai'), args, profileOptions);

    expect(builtFiles(installedCli).filter((file) => !file.startsWith('node_modules/'))).toEqual([
      'LICENSE',
      'README.md',
      ...sourceFiles(packageRoot, 'bin/**/*.mjs'),
      'package.json',
      ...sourceFiles(packageRoot, 'resources/**/*'),
    ]);
    expect(requestedPackages.has('@ezra-ai/docs')).toBe(false);
    expect(cli('--version').trim()).toBe(toolkit.version);
    const help = cli('--help');
    expect(help).toContain('Usage: ezra-ai');
    expect(help).toContain('setup');
    expect(help).not.toMatch(/^\s+(?:init|sync|check|generate)\s/m);
    expect(cli('setup', '--help')).toContain('codex');
    expect(help).toContain('reinstall');
    const recovery = cli('reinstall', '--help').replace(/\s+/g, ' ');
    expect(recovery).toContain('--dry-run');
    expect(recovery).toContain('--yes');
    expect(recovery).toMatch(/local edits.*lost/i);
    expect(recovery).toMatch(/concurrent edit.*between the last read and replacement or deletion.*unnoticed/i);
    expect(recovery).toMatch(
      /fix the cause.*same CLI version and profile.*ezra-ai reinstall --dry-run.*review.*ezra-ai reinstall\b/i,
    );
    expect(existsSync(profile)).toBe(false);
    expect(cli('setup', '--agents', 'codex', '--dry-run')).toContain('AGENTS.md');
    expect(readdirSync(userHome)).toEqual([]);
    cli('setup', '--agents', 'codex');
    expect(cli('setup')).toContain('No changes');
    expect(readFileSync(join(profile, 'AGENTS.md'), 'utf8')).toContain('ezra/docs/readme.md');
    expect(existsSync(join(userHome, '.agents/skills/ezra-brainstorming/SKILL.md'))).toBe(true);
    expect(existsSync(join(profile, 'agents/ezra-architect.toml'))).toBe(true);

    const planScripts = join(userHome, '.agents/skills/ezra-writing-plans/scripts');
    const runPlanScript = (script: string, ...args: string[]) =>
      execFileSync(process.execPath, [join(planScripts, script), ...args], profileOptions).trim();
    const planDirectory = runPlanScript('resolve-plan-directory.mjs');
    expect(dirname(planDirectory)).toBe(join(profile, 'ezra', 'plans'));

    const task = 'em-5142-import';
    const brainstormScripts = join(userHome, '.agents/skills/ezra-brainstorming/scripts');
    const directory = execFileSync(
      process.execPath,
      [join(brainstormScripts, 'resolve-brainstorm-directory.mjs')],
      profileOptions,
    ).trim();
    expect(directory).toBe(join(profile, 'ezra', 'brainstorms', basename(planDirectory)));
    expect(existsSync(join(planScripts, 'validate-brainstorm.mjs'))).toBe(false);
    const brainstorm = join(directory, `${task}.md`);
    mkdirSync(dirname(brainstorm), { recursive: true });
    const legacy = join(directory, 'old.md');
    writeFileSync(legacy, '---\nclarity: 100\n---\n');
    expect(cli('setup')).toContain('No changes');
    expect(readFileSync(legacy, 'utf8')).toBe('---\nclarity: 100\n---\n');
    const index = readFileSync(join(profile, 'ezra/docs/readme.md'), 'utf8');
    expect(index).toContain('(foundation/general/skill-workflow.md)');
    const analyze = join(userHome, '.agents/skills/ezra-analyze/SKILL.md');
    const linkedGuide = join(profile, 'ezra/docs/foundation/analysis/analysis-methodology.md');
    const cleanSkill = readFileSync(analyze);
    const cleanGuide = readFileSync(linkedGuide);
    const notes = join(dirname(analyze), 'notes.md');
    const personal = Buffer.from('local notes\r\n');
    writeFileSync(analyze, 'damaged');
    writeFileSync(notes, personal);
    rmSync(linkedGuide);
    const preview = cli('reinstall', '--dry-run');
    expect(preview).toContain('restore ' + analyze);
    expect(preview).toContain('create ' + linkedGuide);
    expect(preview).toContain(toolkit.version);
    expect(preview).toContain(profile);
    expect(readFileSync(analyze, 'utf8')).toBe('damaged');
    expect(existsSync(linkedGuide)).toBe(false);
    expect(readFileSync(notes)).toEqual(personal);
    expect(cli('reinstall', '--yes')).toContain('Reinstall complete');
    expect(readFileSync(analyze)).toEqual(cleanSkill);
    expect(readFileSync(linkedGuide)).toEqual(cleanGuide);
    expect(readFileSync(notes)).toEqual(personal);
    expect(cli('--version').trim()).toBe(toolkit.version);
    expect(cli('reinstall', '--dry-run')).toContain('No changes.');
    expect(cli('setup')).toContain('No changes.');
    const guideLinks = [...readFileSync(analyze, 'utf8').matchAll(/\]\(([^()]+\/analysis\/[^()]+\.md)\)/g)].map(
      ([, href]) => resolve(dirname(analyze), decodeURIComponent(href!)),
    );
    for (const name of ['analysis-methodology.md', 'risk-assessment.md', 'recommendations.md']) {
      const guide = join(profile, 'ezra/docs/foundation/analysis', name);
      expect(index).toContain(`(foundation/analysis/${name})`);
      expect(guideLinks).toContain(guide);
      expect(readFileSync(guide, 'utf8').trim()).not.toBe('');
    }
    const skill = join(userHome, '.agents/skills/ezra-brainstorming/SKILL.md');
    const link = /\(([^()]+general\/decision-making\.md)\)/.exec(readFileSync(skill, 'utf8'))?.[1];
    expect(link).toBeDefined();
    expect(readFileSync(join(dirname(skill), decodeURIComponent(link!)), 'utf8')).toContain('## Delegation');
    writeFileSync(brainstorm, readyBrainstorm(basename(planDirectory), task));

    expect(
      execFileSync(process.execPath, [join(brainstormScripts, 'validate-brainstorm.mjs'), task], profileOptions).trim(),
    ).toBe(brainstorm);
    expect(readdirSync(cwd)).toEqual([]);
  }, 30000);

  it('preserves the CLI source manifest in the built package', () => {
    const cliManifest = { ...toolkit, version: '1.2.3' };
    writeSource('packages/cli/package.json', JSON.stringify(cliManifest));

    build();

    expect(JSON.parse(readFileSync(join(dist, 'ezra-ai-cli/package.json'), 'utf8'))).toEqual(cliManifest);
  });

  it('builds one package without tests, local guides, or vendored dependencies', () => {
    writeSource('packages/cli/bin/commands/help.mjs', 'export const help = true;');
    writeSource('packages/cli/bin/index.spec.ts', 'test');
    writeSource('packages/cli/bin/index.spec.mjs', 'test');
    writeSource('packages/cli/eslint.config.mjs', 'local config');
    writeSource('packages/cli/node_modules/other/index.mjs', 'dependency');
    writeSource('packages/cli/resources/foundation/.gitkeep', '');
    writeSource('docs/readme.md', 'local guide');

    build();

    expect(builtFiles()).toEqual([
      'ezra-ai-cli/LICENSE',
      'ezra-ai-cli/README.md',
      'ezra-ai-cli/bin/commands/help.mjs',
      'ezra-ai-cli/bin/index.mjs',
      'ezra-ai-cli/package.json',
      'ezra-ai-cli/resources/foundation/templates/global-index.md.hbs',
    ]);
  });

  it('preserves resource paths regardless of module, directory or file type', () => {
    writeSource('packages/cli/resources/foundation/templates/AGENTS.md.hbs', '{{instructions}}');
    writeSource('packages/cli/resources/foundation/testing/skills/test/SKILL.md', 'Test');
    writeSource('packages/cli/resources/foundation/testing/skills/test/examples/input.json', '{"value":1}');
    writeSource('packages/cli/resources/jest/mocking/knowledge/spies/methods.md', 'Spies');
    writeSource('packages/cli/resources/jest/mocking/knowledge/mocks.spec.ts', 'test');
    writeSource('packages/cli/resources/angular/components/references/diagram.svg', '<svg/>');

    build();

    const template = join(dist, 'ezra-ai-cli/resources/foundation/templates/AGENTS.md.hbs');
    expect(builtFiles()).toEqual([
      'ezra-ai-cli/LICENSE',
      'ezra-ai-cli/README.md',
      'ezra-ai-cli/bin/index.mjs',
      'ezra-ai-cli/package.json',
      'ezra-ai-cli/resources/angular/components/references/diagram.svg',
      'ezra-ai-cli/resources/foundation/templates/AGENTS.md.hbs',
      'ezra-ai-cli/resources/foundation/templates/global-index.md.hbs',
      'ezra-ai-cli/resources/foundation/testing/skills/test/SKILL.md',
      'ezra-ai-cli/resources/foundation/testing/skills/test/examples/input.json',
      'ezra-ai-cli/resources/jest/mocking/knowledge/spies/methods.md',
    ]);
    expect(readFileSync(template, 'utf8')).toBe('{{instructions}}');
  });

  it('removes old output directories and stale resources on the next build', () => {
    const document = 'packages/cli/resources/jest/mocking/knowledge/mocks.md';
    writeSource(document, 'Mocks');
    build();
    const firstBuild = builtFiles();

    rmSync(join(root, document));
    writeSource('dist/ai/package.json', '{}');
    writeSource('dist/ezra-ai-docs/package.json', '{}');
    build();

    expect(firstBuild).toContain('ezra-ai-cli/resources/jest/mocking/knowledge/mocks.md');
    expect(builtFiles()).toEqual([
      'ezra-ai-cli/LICENSE',
      'ezra-ai-cli/README.md',
      'ezra-ai-cli/bin/index.mjs',
      'ezra-ai-cli/package.json',
      'ezra-ai-cli/resources/foundation/templates/global-index.md.hbs',
    ]);
  });
});
