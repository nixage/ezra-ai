import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';

import { parse } from 'yaml';
import workspacePackage from '../../../package.json' with { type: 'json' };
import cliPackage from '../package.json' with { type: 'json' };
import cliProject from '../project.json' with { type: 'json' };

const workspace = join(import.meta.dirname, '../../..');
const workflowDirectory = join(workspace, '.github/workflows');

type Workflow = {
  name: string;
  on: Record<
    string,
    {
      branches?: string[];
      tags?: string[];
      inputs?: Record<string, { type: string; required?: boolean }>;
      secrets?: Record<string, { required?: boolean }>;
    } | null
  >;
  permissions: Record<string, string>;
  jobs: Record<
    string,
    {
      if?: string;
      name?: string;
      needs?: string | string[];
      environment?: string;
      concurrency?: { group: string; queue?: string };
      permissions?: Record<string, string>;
      uses?: string;
      with?: Record<string, string>;
      steps?: Array<{
        id?: string;
        if?: string;
        'continue-on-error'?: boolean | string;
        name?: string;
        shell?: string;
        uses?: string;
        run?: string;
        env?: Record<string, string>;
        with?: object;
      }>;
    }
  >;
};

function readWorkflow(file: string) {
  return parse(readFileSync(join(workflowDirectory, file), 'utf8')) as Workflow;
}

function readCiAction(name: string) {
  const path = join(workspace, '.github/actions', name, 'action.yml');
  return parse(readFileSync(path, 'utf8')) as {
    runs: { using: string; steps: NonNullable<Workflow['jobs'][string]['steps']> };
  };
}

function step(workflow: string, job: string, name: string) {
  const candidate = readWorkflow(workflow).jobs[job]?.steps?.find((item) => item.name === name);
  if (!candidate?.run) throw new Error(`Missing ${name} in ${workflow}`);
  return { run: candidate.run, env: candidate.env };
}

let sandbox: string;
let bin: string;

beforeEach(() => {
  sandbox = mkdtempSync(join(tmpdir(), 'ezra-release-workflow-'));
  bin = join(sandbox, 'bin');
  mkdirSync(bin);
});

afterEach(() => rmSync(sandbox, { recursive: true, force: true }));

function run(command: string, env: NodeJS.ProcessEnv) {
  return spawnSync('bash', ['-eo', 'pipefail', '-c', command], {
    cwd: sandbox,
    env: { ...process.env, ...env, PATH: [bin, process.env['PATH']].join(delimiter) },
    encoding: 'utf8',
  });
}

function writeManifest(directory: string, manifest: object) {
  const path = join(sandbox, directory);
  mkdirSync(path, { recursive: true });
  writeFileSync(join(path, 'package.json'), JSON.stringify(manifest));
}

function readManifest(directory: string) {
  return JSON.parse(readFileSync(join(sandbox, directory, 'package.json'), 'utf8')) as {
    name: string;
    version: string;
    dependencies?: Record<string, string>;
  };
}

type StableHistory = 'main-tip' | 'older-main-commit' | 'off-main';
type CiRun = 'success' | 'queued' | 'failure' | 'wrong-commit' | 'missing' | 'api-failure';

function isolatedGitEnv() {
  return {
    GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_DIR: join(sandbox, '.git'),
    GIT_INDEX_FILE: undefined,
    GIT_WORK_TREE: sandbox,
  };
}

function runStable(changes: NodeJS.ProcessEnv, history: StableHistory, ciRun: CiRun) {
  const gitEnv = isolatedGitEnv();
  const repository = run(
    `git init --quiet --initial-branch=main
git config user.name Ezra
git config user.email ezra@example.invalid
git commit --quiet --allow-empty -m 'Initial commit'
git update-ref refs/remotes/origin/main HEAD
if [ "$STABLE_HISTORY" = off-main ]; then
  git switch --quiet --create feature/ez-1-release
fi
git add -- package.json packages/cli/package.json
git commit --quiet -m 'chore(release): v0.0.5'
git tag release-0.0.5
if [ "$STABLE_HISTORY" = older-main-commit ]; then
  git commit --quiet --allow-empty -m 'fix(ez-1): update CLI'
fi
if [ "$STABLE_HISTORY" != off-main ]; then
  git update-ref refs/remotes/origin/main HEAD
fi
git switch --quiet --detach release-0.0.5
git rev-parse HEAD`,
    { ...gitEnv, STABLE_HISTORY: history },
  );
  if (repository.status !== 0) throw new Error(repository.stdout + repository.stderr);

  const request = join(sandbox, 'main-ci-request');
  writeFileSync(
    join(bin, 'gh'),
    `#!/bin/sh
test "$GH_TOKEN" = 'workflow-test-token' || exit 2
printf '%s\\n' "$@" >> "$MAIN_CI_REQUEST"
sha="$(git rev-parse 'release-0.0.5^{commit}')" || exit 2
case "$MAIN_CI_RUN" in
  success) printf '%s\\tcompleted\\tsuccess\\n' "$sha" ;;
  queued) printf '%s\\tqueued\\t\\n' "$sha" ;;
  failure) printf '%s\\tcompleted\\tfailure\\n' "$sha" ;;
  wrong-commit) printf '%s\\tcompleted\\tsuccess\\n' "$(git rev-parse "$sha^")" ;;
  missing) ;;
  api-failure) exit 1 ;;
  *) exit 2 ;;
esac
`,
    { mode: 0o755 },
  );
  const validate = step('release.yml', 'publish', 'Validate release tag');
  const verify = step('release.yml', 'publish', 'Verify release commit');
  const publish = step('release.yml', 'publish', 'Publish stable package');
  expect(verify.env).toEqual({ GH_TOKEN: '${{ github.token }}' });
  const result = run(`${validate.run}\n${verify.run}\n${publish.run}`, {
    ...gitEnv,
    ...validate.env,
    ...verify.env,
    ...publish.env,
    GH_TOKEN: 'workflow-test-token',
    GITHUB_REPOSITORY: 'nixage/ezra-ai',
    GITHUB_REF_NAME: 'release-0.0.5',
    MAIN_CI_REQUEST: request,
    MAIN_CI_RUN: ciRun,
    ...changes,
  });
  if (history === 'off-main' || changes['GITHUB_REF_NAME'] !== undefined) {
    expect(existsSync(request)).toBe(false);
  } else {
    expect(readFileSync(request, 'utf8').trim().split('\n')).toEqual([
      'api',
      '--method',
      'GET',
      'repos/nixage/ezra-ai/actions/workflows/ci.yml/runs',
      '-f',
      'branch=main',
      '-f',
      'event=push',
      '-f',
      `head_sha=${repository.stdout.trim()}`,
      '-F',
      'per_page=1',
      '--jq',
      '.workflow_runs[0] // empty | [.head_sha, .status, .conclusion] | @tsv',
    ]);
  }
  return result;
}

function publishPackage(
  configuration: 'rc' | 'stable',
  changes: NodeJS.ProcessEnv = {},
  {
    bundleFoundation = true,
    stableHistory = 'main-tip',
    ciRun = 'success',
  }: {
    bundleFoundation?: boolean;
    stableHistory?: StableHistory;
    ciRun?: CiRun;
  } = {},
) {
  writeManifest('.', { private: true, version: '0.0.5', scripts: workspacePackage.scripts });
  writeManifest('packages/cli', { ...cliPackage, version: '0.0.5' });
  const cliBin = join(sandbox, 'packages/cli/bin');
  mkdirSync(cliBin);
  writeFileSync(join(cliBin, 'index.mjs'), '#!/usr/bin/env node\n', { mode: 0o755 });
  const resourceDirectory = join(sandbox, 'packages/cli/resources', bundleFoundation ? 'foundation' : 'typescript');
  mkdirSync(resourceDirectory, { recursive: true });
  writeFileSync(join(resourceDirectory, 'example.md'), '# Example resource\n');
  writeFileSync(join(sandbox, 'nx.json'), JSON.stringify({ analytics: false }));
  writeFileSync(join(sandbox, 'README.md'), readFileSync(join(workspace, 'README.md')));
  writeFileSync(join(sandbox, 'LICENSE'), readFileSync(join(workspace, 'LICENSE')));
  symlinkSync(join(workspace, 'node_modules'), join(sandbox, 'node_modules'), 'dir');

  const commands = join(sandbox, 'publish-commands');
  const publisher = join(bin, 'mock-publisher');
  writeFileSync(
    publisher,
    `#!/bin/sh
printf '%s\\n' "$*" >> "$COMMANDS"
test "$1" = publish && test "$FAIL_PUBLISH" != true
`,
    { mode: 0o755 },
  );
  const { publish } = cliProject.targets;
  const target = publish.configurations[configuration];
  expect(target.commands.filter((command) => command.startsWith('npm publish '))).toHaveLength(1);
  const publishCommands = target.commands.map((command) => command.replace(/^npm (?=publish )/, `"${publisher}" `));
  const fixture = {
    ...cliProject,
    targets: {
      ...cliProject.targets,
      publish: { ...publish, configurations: { [configuration]: { ...target, commands: publishCommands } } },
    },
  };
  writeFileSync(join(sandbox, 'packages/cli/project.json'), JSON.stringify(fixture));

  const env = {
    ...changes,
    COMMANDS: commands,
    NX_DAEMON: 'false',
    NX_ISOLATE_PLUGINS: 'false',
    NX_DEFAULT_OUTPUT_STYLE: 'static',
    npm_config_dry_run: 'true',
    npm_config_offline: 'true',
    NODE_AUTH_TOKEN: undefined,
    NPM_TOKEN: undefined,
    ACTIONS_ID_TOKEN_REQUEST_TOKEN: undefined,
    ACTIONS_ID_TOKEN_REQUEST_URL: undefined,
    FAIL_PUBLISH: changes['FAIL_PUBLISH'] ?? '',
  };
  if (configuration === 'stable') return { result: runStable(env, stableHistory, ciRun), commands };
  return {
    result: run('npm run ci:release:publish -- --configuration=rc --skip-nx-cache', {
      RELEASE_VERSION: '0.0.5-rc.31',
      RELEASE_TAG: 'feature-ez-10',
      ...env,
    }),
    commands,
  };
}

it('stops the RC build before versioning or publishing if Foundation resources are missing', () => {
  const { result, commands } = publishPackage('rc', {}, { bundleFoundation: false });

  expect(result.status).not.toBe(0);
  expect(result.stdout + result.stderr).toContain('The CLI package is missing its bundled Foundation resources.');
  expect(readManifest('dist/ezra-ai-cli').version).toBe('0.0.5');
  expect(() => readFileSync(commands, 'utf8')).toThrow();
});

it('routes branch checks through one workflow and limits CI OIDC to Codecov', () => {
  const ci = readWorkflow('ci.yml');

  for (const obsolete of ['feature.yml', 'develop.yml', 'main.yml']) {
    expect(existsSync(join(workflowDirectory, obsolete))).toBe(false);
  }
  for (const obsolete of ['coverage', 'validate-feature-branch', 'verify-changes']) {
    expect(existsSync(join(workspace, '.github/actions', obsolete, 'action.yml'))).toBe(false);
  }
  expect(ci.on).toEqual({
    pull_request: { branches: ['main'] },
    push: { branches: ['main'] },
  });

  expect(ci.permissions).toEqual({ contents: 'read' });
  expect(Object.keys(ci.jobs).sort()).toEqual(['checks', 'codecov']);
  expect(
    Object.keys(ci.jobs)
      .filter((job) => ci.jobs[job]?.permissions?.['id-token'] !== undefined)
      .sort(),
  ).toEqual(['codecov']);
});

it('publishes stable packages only on newly created release tags', () => {
  const workflow = readWorkflow('release.yml');

  for (const obsolete of ['prepare-patch.yml', 'prepare-minor.yml', 'prepare-major.yml', 'stable.yml']) {
    expect(existsSync(join(workflowDirectory, obsolete))).toBe(false);
  }
  expect(existsSync(join(workspace, '.github/actions/prepare-release/action.yml'))).toBe(false);
  expect(workflow.name).toBe('Release');
  expect(workflow.on).toEqual({ push: { tags: ['release-*'] } });
  expect(workflow.permissions).toEqual({ contents: 'read' });
  expect(workflow).not.toHaveProperty('concurrency');
  expect(Object.keys(workflow.jobs)).toEqual(['publish']);
  expect(workflow.jobs['publish']).toMatchObject({
    name: 'Publish stable package',
    if: "github.event_name == 'push' && github.event.created",
    environment: 'npm-stable',
    concurrency: { group: 'npm-publish-latest', queue: 'max' },
  });
  expect(workflow.jobs['publish']?.needs).toBeUndefined();
  expect(workflow.jobs['publish']?.permissions).toEqual({ actions: 'read', contents: 'read', 'id-token': 'write' });
  const steps = workflow.jobs['publish']?.steps ?? [];
  expect(steps.map(({ name, run, uses }) => name ?? uses ?? run)).toEqual([
    'actions/checkout@v7',
    'actions/setup-node@v7',
    'Validate release tag',
    'Verify release commit',
    'npm ci --ignore-scripts',
    'Publish stable package',
  ]);
  expect(steps[0]).toMatchObject({
    with: { 'fetch-depth': 0, 'persist-credentials': false },
  });
  for (const step of steps.slice(2)) {
    expect(step).not.toHaveProperty('if');
    expect(step).not.toHaveProperty('continue-on-error');
  }
});

it('uploads the successful Main checks Cobertura report to Codecov without a stored token', () => {
  const { jobs } = readWorkflow('ci.yml');

  expect(jobs['codecov']).toMatchObject({
    needs: 'checks',
    if: "github.event_name == 'push' && github.ref == 'refs/heads/main'",
    permissions: { contents: 'read', 'id-token': 'write' },
    steps: [
      { uses: 'actions/checkout@v7', with: { 'persist-credentials': false } },
      {
        uses: 'actions/download-artifact@v8',
        with: { name: 'test-reports', path: 'test-artifacts/jest/' },
      },
      {
        with: {
          use_oidc: true,
          files: 'test-artifacts/jest/cobertura-coverage.xml',
          disable_search: true,
          fail_ci_if_error: true,
        },
      },
    ],
  });
  expect(jobs['codecov']?.steps?.[2]?.uses).toMatch(/^codecov\/codecov-action@[0-9a-f]{40}$/);
});

it('installs CI dependencies with the workspace Node.js version and npm cache', () => {
  expect(readCiAction('setup-ci').runs).toMatchObject({
    using: 'composite',
    steps: [
      { uses: 'actions/setup-node@v7', with: { 'node-version-file': '.nvmrc', cache: 'npm' } },
      { shell: 'bash', run: 'npm ci' },
    ],
  });
});

it('runs lint, typecheck, and format checks from one local action', () => {
  expect(readCiAction('codestyle').runs).toMatchObject({
    using: 'composite',
    steps: [
      { shell: 'bash', run: 'npm run ci:lint' },
      { shell: 'bash', run: 'npm run ci:typecheck' },
      { shell: 'bash', run: 'npm run ci:format:check' },
    ],
  });
});

it('runs unit tests, requires coverage, and uploads available reports even when checks fail', () => {
  expect(readCiAction('test').runs).toMatchObject({
    using: 'composite',
    steps: [
      { shell: 'bash', run: 'npm run ci:test:unit:all' },
      { name: 'Require coverage report', shell: 'bash' },
      {
        if: '${{ !cancelled() }}',
        uses: 'actions/upload-artifact@v7',
        with: {
          name: 'test-reports',
          path: 'test-artifacts/jest/',
          'if-no-files-found': 'ignore',
          overwrite: true,
        },
      },
    ],
  });
});

it.each([
  ['missing', undefined, 1],
  ['empty', '', 1],
  ['nonempty', '<coverage/>\n', 0],
])('checks for a %s Cobertura report before uploading it', (_, contents, status) => {
  const coverage = readCiAction('test').runs.steps.find(({ name }) => name === 'Require coverage report');
  if (!coverage?.run) throw new Error('Missing required coverage check');

  const reports = join(sandbox, 'test-artifacts/jest');
  mkdirSync(reports, { recursive: true });
  writeFileSync(join(reports, 'junit.xml'), '<testsuites/>\n');
  if (contents !== undefined) writeFileSync(join(reports, 'cobertura-coverage.xml'), contents);

  const result = run(coverage.run, {});

  expect(result.status).toBe(status);
  if (status !== 0) expect(result.stdout).toContain('Missing or empty Cobertura coverage report.');
});

it('runs codestyle and tests together in the Checks job', () => {
  const { jobs } = readWorkflow('ci.yml');

  expect(jobs['checks']?.needs).toBeUndefined();
  expect(jobs['checks']?.if).toBeUndefined();
  expect(jobs['checks']?.name).toBe('Checks');
  expect(jobs['checks']?.steps).toEqual([
    { uses: 'actions/checkout@v7', with: { 'persist-credentials': false } },
    { uses: './.github/actions/setup-ci' },
    { uses: './.github/actions/codestyle' },
    { uses: './.github/actions/test' },
  ]);
});

it('builds, versions and publishes the bundled CLI from dist using the Nx RC target', () => {
  const { result, commands } = publishPackage('rc');

  if (result.status !== 0) throw new Error(result.stdout + result.stderr);
  expect(readManifest('dist/ezra-ai-cli')).toMatchObject({
    name: '@ezra-ai/cli',
    version: '0.0.5-rc.31',
    repository: cliPackage.repository,
    dependencies: cliPackage.dependencies,
    publishConfig: cliPackage.publishConfig,
  });
  expect(readManifest('packages/cli').version).toBe('0.0.5');
  expect(statSync(join(sandbox, 'dist/ezra-ai-cli/bin/index.mjs')).mode & 0o777).toBe(0o755);
  expect(readFileSync(join(sandbox, 'dist/ezra-ai-cli/resources/foundation/example.md'), 'utf8')).toBe(
    '# Example resource\n',
  );
  expect(readFileSync(commands, 'utf8').trim()).toBe('publish --tag feature-ez-10 --ignore-scripts');
});

it('reports a failed RC publish without attempting to publish again', () => {
  const { result, commands } = publishPackage('rc', { FAIL_PUBLISH: 'true' });

  expect(result.status).not.toBe(0);
  expect(readFileSync(commands, 'utf8').trim()).toBe('publish --tag feature-ez-10 --ignore-scripts');
});

it('builds and publishes the manually tagged stable CLI under latest using the committed version', () => {
  const { result, commands } = publishPackage('stable');

  if (result.status !== 0) throw new Error(result.stdout + result.stderr);
  expect(readManifest('dist/ezra-ai-cli').version).toBe('0.0.5');
  expect(readManifest('packages/cli').version).toBe('0.0.5');
  expect(readFileSync(join(sandbox, 'dist/ezra-ai-cli/resources/foundation/example.md'), 'utf8')).toBe(
    '# Example resource\n',
  );
  expect(readFileSync(commands, 'utf8').trim()).toBe('publish --ignore-scripts');
});

it('rejects a release tag whose version differs from the stable source', () => {
  const { result, commands } = publishPackage('stable', { GITHUB_REF_NAME: 'release-0.0.6' });

  expect(result.status).not.toBe(0);
  expect(result.stderr).toContain('Expected release tag matching the stable CLI package version 0.0.5.');
  expect(() => readManifest('dist/ezra-ai-cli')).toThrow();
  expect(() => readFileSync(commands, 'utf8')).toThrow();
});

it('publishes an earlier main commit if its own CI run passed', () => {
  const { result, commands } = publishPackage('stable', {}, { stableHistory: 'older-main-commit' });

  if (result.status !== 0) throw new Error(result.stdout + result.stderr);
  expect(readFileSync(commands, 'utf8').trim()).toBe('publish --ignore-scripts');
});

it.each<[CiRun, string]>([
  ['queued', 'status: queued, conclusion: none'],
  ['failure', 'status: completed, conclusion: failure'],
  ['missing', 'status: missing, conclusion: none'],
  ['wrong-commit', 'status: completed, conclusion: success'],
  ['api-failure', 'Unable to verify Main CI'],
])('rejects a release when the Main CI run is %s', (ciRun, error) => {
  const { result, commands } = publishPackage('stable', {}, { ciRun });

  expect(result.status).toBe(1);
  expect(result.stdout).toContain(error);
  expect(() => readManifest('dist/ezra-ai-cli')).toThrow();
  expect(existsSync(commands)).toBe(false);
});

it('rejects a release commit outside main before querying GitHub or publishing', () => {
  const { result, commands } = publishPackage('stable', {}, { stableHistory: 'off-main' });

  expect(result.status).toBe(1);
  expect(result.stdout).toContain('must point to a commit in main history');
  expect(() => readManifest('dist/ezra-ai-cli')).toThrow();
  expect(existsSync(commands)).toBe(false);
});
