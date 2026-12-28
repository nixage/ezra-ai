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
    inputs?: Record<string, { required?: boolean }>;
    runs: { using: string; steps: NonNullable<Workflow['jobs'][string]['steps']> };
  };
}

function step(workflow: string, job: string, name: string) {
  const candidate = readWorkflow(workflow).jobs[job]?.steps?.find((item) => item.name === name);
  if (!candidate?.run) throw new Error(`Missing ${name} in ${workflow}`);
  return { run: candidate.run, env: candidate.env };
}

function releaseStep(name: string) {
  const candidate = readCiAction('prepare-release').runs.steps.find((item) => item.name === name);
  if (!candidate?.run) throw new Error(`Missing ${name} in prepare-release action`);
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

function runDevelopCandidate(changes: NodeJS.ProcessEnv) {
  const publish = step('ci.yml', 'publish', 'Publish candidate package');
  return run(publish.run, { ...publish.env, ...changes });
}

function validateFeatureBranch(branch: string) {
  const validate = readCiAction('validate-feature-branch').runs.steps[0];
  if (!validate?.run) throw new Error('Missing feature branch validation');
  expect(validate.env).toEqual({ FEATURE_BRANCH: '${{ inputs.branch }}' });
  return run(validate.run, { FEATURE_BRANCH: branch });
}

type StableHistory = 'prepared' | 'unmarked' | 'later-main-commit';

function isolatedGitEnv() {
  return {
    GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_DIR: join(sandbox, '.git'),
    GIT_INDEX_FILE: undefined,
    GIT_WORK_TREE: sandbox,
  };
}

function runStable(changes: NodeJS.ProcessEnv, history: StableHistory) {
  const gitEnv = {
    ...isolatedGitEnv(),
    PREPARE_RELEASE: history === 'unmarked' ? 'false' : 'true',
    ADVANCE_MAIN: history === 'later-main-commit' ? 'true' : 'false',
  };
  const repository = run(
    `git init --quiet
git add -- package.json packages/cli/package.json
git -c user.name=Ezra -c user.email=ezra@example.invalid commit --quiet -m 'chore(release): v0.0.5'
if [ "$PREPARE_RELEASE" = true ]; then
  git tag prepared-release-0.0.5
fi
if [ "$ADVANCE_MAIN" = true ]; then
  git -c user.name=Ezra -c user.email=ezra@example.invalid commit --quiet --allow-empty -m 'fix(ez-1): update CLI'
fi
git update-ref refs/remotes/origin/main HEAD`,
    gitEnv,
  );
  if (repository.status !== 0) throw new Error(repository.stdout + repository.stderr);

  const validate = step('release.yml', 'publish', 'Validate release tag');
  const verify = step('release.yml', 'publish', 'Verify release commit');
  const publish = step('release.yml', 'publish', 'Publish stable package');
  return run(`${validate.run}\n${verify.run}\n${publish.run}`, {
    ...gitEnv,
    ...validate.env,
    ...verify.env,
    ...publish.env,
    GITHUB_REF_NAME: 'release-0.0.5',
    ...changes,
  });
}

function prepareReleaseCommit(conflict = false) {
  writeManifest('.', { name: 'ezra-ai', version: '0.0.5' });
  writeManifest('packages/cli', { name: '@ezra-ai/cli', version: '0.0.5' });
  const lockfile = join(sandbox, 'package-lock.json');
  writeFileSync(lockfile, JSON.stringify({ name: 'ezra-ai', version: '0.0.5', lockfileVersion: 3 }));
  const env = { ...isolatedGitEnv(), CONFLICT: String(conflict), GH_TOKEN: 'release-app-test-token' };
  const repository = run(
    `git init --quiet
git config user.name Ezra
git config user.email ezra@example.invalid
git add -- package.json package-lock.json packages/cli/package.json
git commit --quiet -m 'fix(ez-1): start release'
base="$(git rev-parse HEAD)"
if [ "$CONFLICT" = true ]; then
  printf '%s\n' '{"name":"ezra-ai","version":"0.1.0"}' > package.json
  git add -- package.json
else
  printf '%s\n' 'Develop-only change' > develop.txt
  git add -- develop.txt
fi
git commit --quiet -m 'fix(ez-2): update develop'
git update-ref refs/remotes/origin/develop HEAD
git switch --quiet --detach "$base"`,
    env,
  );
  if (repository.status !== 0) throw new Error(repository.stdout + repository.stderr);

  writeManifest('.', { name: 'ezra-ai', version: '0.0.6' });
  writeManifest('packages/cli', { name: '@ezra-ai/cli', version: '0.0.6' });
  writeFileSync(lockfile, JSON.stringify({ name: 'ezra-ai', version: '0.0.6', lockfileVersion: 3 }));
  const commit = releaseStep('Commit release version');
  const committed = run(commit.run, env);
  if (committed.status !== 0) throw new Error(committed.stdout + committed.stderr);

  writeFileSync(
    join(bin, 'gh'),
    `#!/bin/sh
test "$*" = 'auth setup-git --hostname github.com' && test "$GH_TOKEN" = 'release-app-test-token'
`,
    { mode: 0o755 },
  );
  return env;
}

function prepareAndSynchronizeDevelop(conflict = false) {
  const env = prepareReleaseCommit(conflict);
  const pushArguments = join(sandbox, 'push-arguments');
  const push = releaseStep('Push release commit');
  const result = run(
    `git() {
  if [ "$1" = push ]; then
    printf '%s\n' "$@" >> "$PUSH_ARGUMENTS"
  else
    command git "$@"
  fi
}
${push.run}`,
    { ...env, PUSH_ARGUMENTS: pushArguments },
  );
  return { result, pushArguments, env };
}

function publishPackage(
  configuration: 'rc' | 'next' | 'stable',
  changes: NodeJS.ProcessEnv = {},
  {
    bundleFoundation = true,
    stableHistory = 'prepared',
  }: {
    bundleFoundation?: boolean;
    stableHistory?: StableHistory;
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
  const candidateCommands = target.commands.map((command) => command.replace(/^npm (?=publish )/, `"${publisher}" `));
  const fixture = {
    ...cliProject,
    targets: {
      ...cliProject.targets,
      publish: { ...publish, configurations: { [configuration]: { ...target, commands: candidateCommands } } },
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
  if (configuration === 'stable') return { result: runStable(env, stableHistory), commands };
  if (configuration === 'next') return { result: runDevelopCandidate(env), commands };
  return {
    result: run('npm run ci:release:publish -- --configuration=rc --skip-nx-cache', {
      RELEASE_VERSION: '0.0.5-rc.31',
      RELEASE_TAG: 'feature-ez-10',
      ...env,
    }),
    commands,
  };
}

it.each(['feature/ez-10-docs', 'feature/ez-123-fix-release-docs'])('accepts feature branch %s', (branch) => {
  expect(validateFeatureBranch(branch).status).toBe(0);
});

it.each(['develop', 'main', 'feature/ez-10-docs.BAD', 'feature/ez-10-docs--foo', 'feature/ez-10-docs-'])(
  'rejects malformed feature branch %s',
  (branch) => {
    const result = validateFeatureBranch(branch);

    expect(result.status).toBe(1);
    expect(result.stderr).toContain('Expected feature/ez-<number>-<slug>.');
  },
);

it('stops the RC build before versioning or publishing if Foundation resources are missing', () => {
  const { result, commands } = publishPackage('rc', {}, { bundleFoundation: false });

  expect(result.status).not.toBe(0);
  expect(result.stdout + result.stderr).toContain('The CLI package is missing its bundled Foundation resources.');
  expect(readManifest('dist/ezra-ai-cli').version).toBe('0.0.5');
  expect(() => readFileSync(commands, 'utf8')).toThrow();
});

it('routes branch checks through one workflow and limits OIDC to publishing packages or coverage', () => {
  const ci = readWorkflow('ci.yml');

  for (const obsolete of ['feature.yml', 'develop.yml', 'main.yml']) {
    expect(existsSync(join(workflowDirectory, obsolete))).toBe(false);
  }
  expect(ci.on).toEqual({
    pull_request: { branches: ['develop'] },
    push: { branches: ['feature/ez-[0-9]+-[a-z0-9]*', 'develop', 'main'] },
  });

  expect(ci.permissions).toEqual({ contents: 'read' });
  expect(Object.keys(ci.jobs).sort()).toEqual([
    'codecov',
    'codestyle',
    'coverage',
    'publish',
    'test',
    'validate-feature-branch',
    'verify-changes',
  ]);
  expect(
    Object.keys(ci.jobs)
      .filter((job) => ci.jobs[job]?.permissions?.['id-token'] !== undefined)
      .sort(),
  ).toEqual(['codecov', 'publish']);
  expect(ci.jobs['publish']).toMatchObject({
    needs: 'coverage',
    if: "github.event_name == 'push' && github.ref == 'refs/heads/develop' && github.actor != 'nixage-ezra-release[bot]'",
    environment: 'npm-next',
    permissions: { contents: 'read', 'id-token': 'write' },
  });
});

it('reports the required verification checks only for pull requests and develop pushes', () => {
  const { jobs } = readWorkflow('ci.yml');
  const checkout = { uses: 'actions/checkout@v7', with: { 'persist-credentials': false } };

  expect(jobs['verify-changes']).toMatchObject({
    name: "${{ github.event_name == 'pull_request' && 'Verify changes' || github.ref == 'refs/heads/develop' && 'Verify develop' || 'Verify CI' }}",
    needs: ['coverage', 'publish'],
    if: "${{ always() && (github.event_name == 'pull_request' || github.ref == 'refs/heads/develop') }}",
    steps: [
      checkout,
      {
        uses: './.github/actions/verify-changes',
        with: {
          'coverage-result': '${{ needs.coverage.result }}',
          'publish-result': '${{ needs.publish.result }}',
          'expected-publish-result':
            "${{ (github.event_name == 'pull_request' || github.actor == 'nixage-ezra-release[bot]') && 'skipped' || 'success' }}",
        },
      },
    ],
  });
});

it.each([
  ['success', 'success', 'success', 0],
  ['failure', 'success', 'success', 1],
  ['skipped', 'success', 'success', 1],
  ['cancelled', 'success', 'success', 1],
  ['success', 'failure', 'success', 1],
  ['success', 'cancelled', 'success', 1],
  ['success', 'skipped', 'success', 1],
  ['success', 'skipped', 'skipped', 0],
  ['success', 'success', 'skipped', 1],
])('verifies CI %s and publish %s against expected publish %s', (coverage, publish, expected, status) => {
  const path = join(workspace, '.github/actions/verify-changes/action.yml');
  const action = parse(readFileSync(path, 'utf8')) as {
    inputs: Record<string, { default?: string }>;
    runs: { using: string; steps: Array<{ run: string; shell: string; env: Record<string, string> }> };
  };
  expect(action.inputs['publish-result']?.default).toBe('success');
  expect(action.inputs['expected-publish-result']?.default).toBe('success');
  expect(action.runs.using).toBe('composite');
  const verification = action.runs.steps[0];
  if (!verification) throw new Error('Missing shared verification step');
  expect(verification.shell).toBe('bash');
  expect(verification.env).toEqual({
    COVERAGE_RESULT: '${{ inputs.coverage-result }}',
    PUBLISH_RESULT: '${{ inputs.publish-result }}',
    EXPECTED_PUBLISH_RESULT: '${{ inputs.expected-publish-result }}',
  });
  expect(
    run(verification.run, {
      COVERAGE_RESULT: coverage,
      PUBLISH_RESULT: publish,
      EXPECTED_PUBLISH_RESULT: expected,
    }).status,
  ).toBe(status);
});

it('prepares a selected release increment on main and publishes only on new release tags', () => {
  const workflow = readWorkflow('release.yml');

  for (const obsolete of ['prepare-patch.yml', 'prepare-minor.yml', 'prepare-major.yml', 'stable.yml']) {
    expect(existsSync(join(workflowDirectory, obsolete))).toBe(false);
  }
  expect(workflow.name).toBe('Release');
  expect(workflow.on).toEqual({
    workflow_dispatch: {
      inputs: {
        increment: {
          description: 'Version increment',
          type: 'choice',
          required: true,
          default: 'patch',
          options: ['patch', 'minor', 'major'],
        },
      },
    },
    push: { tags: ['release-*'] },
  });
  expect(workflow.permissions).toEqual({ contents: 'read' });
  expect(workflow).not.toHaveProperty('concurrency');
  expect(Object.keys(workflow.jobs).sort()).toEqual(['prepare-release', 'publish']);
  expect(workflow.jobs['prepare-release']).toEqual({
    name: 'Prepare release',
    if: "github.event_name == 'workflow_dispatch' && github.ref == 'refs/heads/main'",
    'runs-on': 'ubuntu-latest',
    environment: 'release-prepare',
    permissions: { actions: 'read', contents: 'read' },
    concurrency: { group: 'prepare-stable-release', queue: 'max' },
    steps: [
      {
        uses: 'actions/checkout@v7',
        with: { ref: '${{ github.sha }}', 'fetch-depth': 0, 'persist-credentials': false },
      },
      {
        uses: './.github/actions/prepare-release',
        with: {
          increment: '${{ inputs.increment }}',
          'app-client-id': '${{ vars.EZRA_RELEASE_APP_CLIENT_ID }}',
          'app-private-key': '${{ secrets.EZRA_RELEASE_APP_PRIVATE_KEY }}',
        },
      },
    ],
  });
  expect(workflow.jobs['publish']).toMatchObject({
    name: 'Publish stable package',
    if: "github.event_name == 'push' && github.event.created",
    environment: 'npm-stable',
    concurrency: { group: 'npm-publish-latest', queue: 'max' },
  });
  expect(workflow.jobs['publish']?.needs).toBeUndefined();
  expect(workflow.jobs['publish']?.permissions).toEqual({ contents: 'read', 'id-token': 'write' });
});

it('shares the release preparation steps through a composite action', () => {
  const action = readCiAction('prepare-release');

  expect(action.runs.using).toBe('composite');
  expect(action.inputs).toMatchObject({
    increment: { required: true },
    'app-client-id': { required: true },
    'app-private-key': { required: true },
  });
});

it('uploads the successful Main checks Cobertura report to Codecov without a stored token', () => {
  const { jobs } = readWorkflow('ci.yml');

  expect(jobs['codecov']).toMatchObject({
    needs: 'coverage',
    if: "github.event_name == 'push' && github.ref == 'refs/heads/main'",
    permissions: { contents: 'read', 'id-token': 'write' },
    steps: [
      { uses: 'actions/checkout@v7', with: { 'persist-credentials': false } },
      {
        uses: 'actions/download-artifact@v8',
        with: { name: 'coverage-report', path: 'test-artifacts/jest/' },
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

it('validates the committed release before requesting the app token or pushing any refs', () => {
  const { steps } = readCiAction('prepare-release').runs;
  expect(steps.map(({ name, uses }) => name ?? uses)).toEqual([
    'Require successful Main CI',
    'actions/setup-node@v7',
    'Bump release version',
    'Install dependencies',
    'Format release changes',
    'Commit release version',
    'Check release commit',
    'Create release app token',
    'Push release commit',
  ]);
  for (const name of [
    'Require successful Main CI',
    'Check release commit',
    'Create release app token',
    'Push release commit',
  ]) {
    const releaseStep = steps.find((candidate) => candidate.name === name);
    expect(releaseStep?.if).toBeUndefined();
    expect(releaseStep?.['continue-on-error']).toBeUndefined();
  }
  const ciCommands = ['codestyle', 'test']
    .flatMap((name) => readCiAction(name).runs.steps)
    .map(({ run }) => run)
    .filter(Boolean);
  expect(releaseStep('Install dependencies')).toMatchObject({ run: 'npm ci', env: { HUSKY: '0' } });
  expect(releaseStep('Format release changes').run).toBe('npm run ci:format');
  expect(releaseStep('Check release commit').run.trim().split('\n')).toEqual(ciCommands);
  expect(steps.find(({ id }) => id === 'release-token')).toMatchObject({
    uses: 'actions/create-github-app-token@v3',
    with: {
      'client-id': '${{ inputs.app-client-id }}',
      'private-key': '${{ inputs.app-private-key }}',
      'permission-contents': 'write',
    },
  });
  expect(releaseStep('Push release commit').env).toEqual({
    GH_TOKEN: '${{ steps.release-token.outputs.token }}',
  });
});

it.each([
  ['successful run for the selected commit', 'selected\tcompleted\tsuccess', '0', 0],
  ['run for another commit', 'another\tcompleted\tsuccess', '0', 1],
  ['running workflow', 'selected\tin_progress\t', '0', 1],
  ['failed workflow', 'selected\tcompleted\tfailure', '0', 1],
  ['cancelled workflow', 'selected\tcompleted\tcancelled', '0', 1],
  ['missing workflow run', '', '0', 1],
  ['API failure', '', '1', 1],
])('requires Main CI before bump when API reports %s', (_scenario, response, apiExit, expectedExit) => {
  const gate = releaseStep('Require successful Main CI');
  expect(gate.env).toEqual({ GH_TOKEN: '${{ github.token }}' });
  const request = join(sandbox, 'main-ci-request');
  writeFileSync(
    join(bin, 'gh'),
    `#!/bin/sh
test "$GH_TOKEN" = 'workflow-test-token' || exit 2
printf '%s\\n' "$@" > "$MAIN_CI_REQUEST"
printf '%s\\n' "$MAIN_CI_RESPONSE"
exit "$MAIN_CI_API_EXIT"
`,
    { mode: 0o755 },
  );

  const result = run(gate.run, {
    GH_TOKEN: 'workflow-test-token',
    GITHUB_REPOSITORY: 'nixage/ezra-ai',
    GITHUB_SHA: 'selected',
    MAIN_CI_REQUEST: request,
    MAIN_CI_RESPONSE: response,
    MAIN_CI_API_EXIT: apiExit,
  });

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
    'head_sha=selected',
    '-F',
    'per_page=1',
    '--jq',
    '.workflow_runs[0] // empty | [.head_sha, .status, .conclusion] | @tsv',
  ]);
  expect(result.status).toBe(expectedExit);
  if (expectedExit !== 0) expect(result.stdout).toContain('::error::');
});

function createVersionBumpWorkspace() {
  writeManifest('.', { name: 'ezra-ai', private: true, version: '1.2.3', workspaces: ['packages/*'] });
  writeManifest('packages/cli', { name: '@ezra-ai/cli', version: '1.2.3' });
  const env = { npm_config_offline: 'true' };
  const lock = run('npm install --package-lock-only --ignore-scripts --no-audit --no-fund', env);
  if (lock.status !== 0) throw new Error(lock.stdout + lock.stderr);
  return env;
}

it.each([
  ['patch', '1.2.4'],
  ['minor', '1.3.0'],
  ['major', '2.0.0'],
])('prepares a %s version of %s in both manifests and the lockfile', (increment, version) => {
  const env = createVersionBumpWorkspace();
  const bump = releaseStep('Bump release version');
  const result = run(bump.run, { ...env, INCREMENT: increment });

  if (result.status !== 0) throw new Error(result.stdout + result.stderr);
  expect(readManifest('.').version).toBe(version);
  expect(readManifest('packages/cli').version).toBe(version);
  expect(JSON.parse(readFileSync(join(sandbox, 'package-lock.json'), 'utf8'))).toMatchObject({
    version,
    packages: {
      '': { version },
      'packages/cli': { version },
    },
  });
});

it('rejects an explicit version without changing either manifest or the lockfile', () => {
  const env = createVersionBumpWorkspace();
  const files = ['package.json', 'packages/cli/package.json', 'package-lock.json'];
  const before = files.map((file) => readFileSync(join(sandbox, file), 'utf8'));
  const bump = releaseStep('Bump release version');
  expect(bump.env?.['INCREMENT']).toBe('${{ inputs.increment }}');

  const result = run(bump.run, { ...env, INCREMENT: '1.2.4' });

  expect(result.status).toBe(1);
  expect(result.stderr).toContain('Expected release increment: patch, minor, or major.');
  expect(files.map((file) => readFileSync(join(sandbox, file), 'utf8'))).toEqual(before);
});

it('pushes the prepared main and develop commits with the release marker in one atomic update', () => {
  const { result, pushArguments, env } = prepareAndSynchronizeDevelop();

  if (result.status !== 0) throw new Error(result.stdout + result.stderr);
  const releaseSha = run('git rev-parse HEAD^2', env);
  expect(releaseSha.status).toBe(0);
  const release = releaseSha.stdout.trim();
  expect(readManifest('.').version).toBe('0.0.6');
  expect(readManifest('packages/cli').version).toBe('0.0.6');
  expect(readFileSync(join(sandbox, 'develop.txt'), 'utf8').trim()).toBe('Develop-only change');
  expect(readFileSync(pushArguments, 'utf8').trim().split('\n')).toEqual([
    'push',
    '--atomic',
    'origin',
    `${release}:refs/heads/main`,
    'HEAD:refs/heads/develop',
    `${release}:refs/tags/prepared-release-0.0.6`,
  ]);
});

it('stops before pushing release refs when the develop merge conflicts', () => {
  const { result, pushArguments } = prepareAndSynchronizeDevelop(true);

  expect(result.status).toBe(1);
  expect(result.stdout).toContain('CONFLICT');
  expect(() => readFileSync(pushArguments, 'utf8')).toThrow();
});

it('leaves both branches and the prepared tag unchanged when origin rejects the tag', () => {
  const env = { ...prepareReleaseCommit(), REMOTE_PATH: join(sandbox, 'origin.git') };
  const remote = run('git init --bare --quiet "$REMOTE_PATH"', {
    ...env,
    GIT_DIR: undefined,
    GIT_WORK_TREE: undefined,
  });
  if (remote.status !== 0) throw new Error(remote.stdout + remote.stderr);
  const seeded = run(
    `git remote add origin "$REMOTE_PATH"
git push --quiet origin HEAD^:refs/heads/main refs/remotes/origin/develop:refs/heads/develop`,
    env,
  );
  if (seeded.status !== 0) throw new Error(seeded.stdout + seeded.stderr);
  writeFileSync(
    join(env.REMOTE_PATH, 'hooks/update'),
    `#!/bin/sh
if [ "$1" = refs/tags/prepared-release-0.0.6 ]; then
  echo 'Test hook rejected the prepared release tag' >&2
  exit 1
fi
`,
    { mode: 0o755 },
  );
  const listRefs = 'git ls-remote --refs origin refs/heads/main refs/heads/develop refs/tags/prepared-release-0.0.6';
  const before = run(listRefs, env);
  expect(before.status).toBe(0);
  expect(
    before.stdout
      .trim()
      .split('\n')
      .map((line) => line.split('\t')[1]),
  ).toEqual(['refs/heads/develop', 'refs/heads/main']);

  const push = releaseStep('Push release commit');
  const result = run(push.run, env);

  expect(result.status).toBe(1);
  expect(result.stderr).toContain('Test hook rejected the prepared release tag');
  const after = run(listRefs, env);
  expect(after.status).toBe(0);
  expect(after.stdout).toBe(before.stdout);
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

it('runs unit tests and uploads available reports even when tests fail', () => {
  expect(readCiAction('test').runs).toMatchObject({
    using: 'composite',
    steps: [
      { shell: 'bash', run: 'npm run ci:test:unit:all' },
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

it('collects Cobertura coverage from the uploaded test reports', () => {
  expect(readCiAction('coverage').runs).toMatchObject({
    using: 'composite',
    steps: [
      {
        uses: 'actions/download-artifact@v8',
        with: { name: 'test-reports', path: 'test-artifacts/jest/' },
      },
      {
        uses: 'actions/upload-artifact@v7',
        with: {
          name: 'coverage-report',
          path: 'test-artifacts/jest/cobertura-coverage.xml',
          'if-no-files-found': 'error',
          overwrite: true,
        },
      },
    ],
  });
});

it('validates feature branch names on pushes without setting up dependencies', () => {
  const { jobs } = readWorkflow('ci.yml');

  expect(jobs['validate-feature-branch']?.needs).toBeUndefined();
  expect(jobs['validate-feature-branch']).toMatchObject({
    if: "github.event_name == 'push' && startsWith(github.ref, 'refs/heads/feature/')",
    steps: [
      { uses: 'actions/checkout@v7', with: { 'persist-credentials': false } },
      { uses: './.github/actions/validate-feature-branch', with: { branch: '${{ github.ref_name }}' } },
    ],
  });
});

it('runs the shared CI jobs in sequence for pull requests and pushes to develop or main', () => {
  const { jobs } = readWorkflow('ci.yml');
  const checkout = { uses: 'actions/checkout@v7', with: { 'persist-credentials': false } };

  expect(jobs['codestyle']?.needs).toBeUndefined();
  expect(jobs['codestyle']?.if).toBe(
    "github.event_name == 'pull_request' || github.ref == 'refs/heads/develop' || github.ref == 'refs/heads/main'",
  );
  expect(jobs['test']?.needs).toBe('codestyle');
  expect(jobs['test']?.if).toBeUndefined();

  for (const job of ['codestyle', 'test']) {
    expect(jobs[job]?.steps).toEqual([
      checkout,
      { uses: './.github/actions/setup-ci' },
      { uses: `./.github/actions/${job}` },
    ]);
  }
  expect(jobs['coverage']?.needs).toBe('test');
  expect(jobs['coverage']?.if).toBeUndefined();
  expect(jobs['coverage']?.steps).toEqual([checkout, { uses: './.github/actions/coverage' }]);
});

it('builds the candidate in the publishing job from a fresh dependency install', () => {
  const { jobs } = readWorkflow('ci.yml');

  expect(jobs['publish']?.steps?.some(({ uses }) => uses?.startsWith('actions/download-artifact@'))).toBe(false);
  expect(jobs['publish']?.steps?.some(({ run }) => run === 'npm ci --ignore-scripts')).toBe(true);
  expect(jobs['publish']?.steps?.find(({ uses }) => uses === 'actions/setup-node@v7')).toMatchObject({
    with: { 'package-manager-cache': false },
  });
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

it.each(['35670001', '35670002'])('publishes the bundled CLI under next using run ID %s', (runId) => {
  const { result, commands } = publishPackage('next', { GITHUB_RUN_ID: runId, GITHUB_RUN_NUMBER: '32' });

  if (result.status !== 0) throw new Error(result.stdout + result.stderr);
  expect(readManifest('dist/ezra-ai-cli').version).toBe(`0.0.5-next.${runId}`);
  expect(readManifest('packages/cli').version).toBe('0.0.5');
  expect(readFileSync(join(sandbox, 'dist/ezra-ai-cli/resources/foundation/example.md'), 'utf8')).toBe(
    '# Example resource\n',
  );
  expect(readFileSync(commands, 'utf8').trim()).toBe('publish --tag next --ignore-scripts');
});

it('reports a failed RC publish without attempting to publish again', () => {
  const { result, commands } = publishPackage('rc', { FAIL_PUBLISH: 'true' });

  expect(result.status).not.toBe(0);
  expect(readFileSync(commands, 'utf8').trim()).toBe('publish --tag feature-ez-10 --ignore-scripts');
});

it('builds and publishes the tagged stable CLI under latest using the committed version', () => {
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

it.each<StableHistory>(['unmarked', 'later-main-commit'])(
  'rejects a stable tag on %s even when the version and main ancestry match',
  (stableHistory) => {
    const { result, commands } = publishPackage('stable', {}, { stableHistory });

    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('Release tag release-0.0.5 must point to the prepared release commit.');
    expect(() => readManifest('dist/ezra-ai-cli')).toThrow();
    expect(() => readFileSync(commands, 'utf8')).toThrow();
  },
);
