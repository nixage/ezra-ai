import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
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
      needs?: string;
      outputs?: Record<string, string>;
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

function runCandidate(workflow: 'feature' | 'develop', changes: NodeJS.ProcessEnv) {
  const publish = step(`${workflow}.yml`, 'publish', 'Publish candidate package');
  const env = {
    ...publish.env,
    GITHUB_REF_NAME: workflow === 'feature' ? 'feature/ez-10-docs' : 'develop',
    GITHUB_RUN_NUMBER: '31',
    ...changes,
  };
  if (workflow === 'develop') return run(publish.run, env);

  const validate = step('feature.yml', 'checks', 'Validate feature branch');
  const output = join(sandbox, 'feature-output');
  const check = run(validate.run, { ...env, GITHUB_OUTPUT: output });
  if (check.status !== 0) return check;

  const tag = readFileSync(output, 'utf8').match(/^tag=(.*)$/m)?.[1];
  return run(publish.run, { ...env, RELEASE_TAG: tag });
}

function probeFeatureRelease(changes: NodeJS.ProcessEnv = {}) {
  writeManifest('.', { version: '0.0.5' });
  writeFileSync(
    join(bin, 'npm'),
    `#!/bin/sh
test "$*" = 'run ci:release:publish -- --configuration=rc --skip-nx-cache' || exit 1
printf '%s\n' "$RELEASE_VERSION" "$RELEASE_TAG"
`,
    { mode: 0o755 },
  );
  return runCandidate('feature', changes);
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

  const validate = step('stable.yml', 'publish', 'Validate release tag');
  const verify = step('stable.yml', 'publish', 'Verify release commit');
  const publish = step('stable.yml', 'publish', 'Publish stable package');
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
  const commit = step('prepare-release.yml', 'prepare', 'Commit release version');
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
  const push = step('prepare-release.yml', 'prepare', 'Push release commit');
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
  const result =
    configuration === 'stable'
      ? runStable(env, stableHistory)
      : runCandidate(configuration === 'rc' ? 'feature' : 'develop', env);
  return { result, commands };
}

it('passes a new RC version and the same task tag to the CI release command', () => {
  const result = probeFeatureRelease({ GITHUB_RUN_NUMBER: '32' });

  expect(result.status).toBe(0);
  expect(result.stdout.trim().split('\n')).toEqual(['0.0.5-rc.32', 'feature-ez-10']);
});

it('uses only the task number when a feature branch has a multiword slug', () => {
  const result = probeFeatureRelease({ GITHUB_REF_NAME: 'feature/ez-123-fix-release-docs' });

  expect(result.status).toBe(0);
  expect(result.stdout.trim().split('\n')).toEqual(['0.0.5-rc.31', 'feature-ez-123']);
});

it.each(['feature/ez-10-docs.BAD', 'feature/ez-10-docs--foo', 'feature/ez-10-docs-'])(
  'rejects malformed feature branch %s before building or publishing',
  (branch) => {
    const { result, commands } = publishPackage('rc', { GITHUB_REF_NAME: branch });

    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('Expected feature/ez-<number>-<slug>.');
    expect(() => readManifest('dist/ezra-ai-cli')).toThrow();
    expect(() => readFileSync(commands, 'utf8')).toThrow();
  },
);

it('stops the RC build before versioning or publishing if Foundation resources are missing', () => {
  const { result, commands } = publishPackage('rc', {}, { bundleFoundation: false });

  expect(result.status).not.toBe(0);
  expect(result.stdout + result.stderr).toContain('The CLI package is missing its bundled Foundation resources.');
  expect(readManifest('dist/ezra-ai-cli').version).toBe('0.0.5');
  expect(() => readFileSync(commands, 'utf8')).toThrow();
});

it('keeps each workflow on its own events and limits OIDC to publishing packages or coverage', () => {
  const feature = readWorkflow('feature.yml');
  const develop = readWorkflow('develop.yml');
  const main = readWorkflow('main.yml');
  const stable = readWorkflow('stable.yml');

  expect(feature.on).toEqual({ push: { branches: ['feature/ez-[0-9]+-[a-z0-9]*'] }, pull_request: null });
  expect(develop.on).toEqual({ push: { branches: ['develop'] } });
  expect(main.on).toEqual({ push: { branches: ['main'] } });
  expect(stable.on).toEqual({ push: { tags: ['release-*'] } });

  for (const [workflow, releaseJob, environment] of [
    [feature, 'publish', 'npm-feature'],
    [develop, 'publish', 'npm-next'],
  ] as const) {
    expect(workflow.permissions).toEqual({ contents: 'read' });
    expect(Object.keys(workflow.jobs).sort()).toEqual(['checks', releaseJob]);
    expect(workflow.jobs['checks']?.permissions?.['id-token']).toBeUndefined();
    expect(workflow.jobs[releaseJob]?.environment).toBe(environment);
    expect(workflow.jobs[releaseJob]?.permissions?.['id-token']).toBe('write');
  }
  expect(feature.jobs['publish']?.needs).toBe('checks');
  expect(feature.jobs['publish']?.if).toBe("github.event_name == 'push' && vars.PUBLISH_FEATURE_RC == 'true'");
  expect(feature.jobs['checks']?.steps?.[0]).toMatchObject({
    id: 'feature',
    if: "github.event_name == 'push'",
    name: 'Validate feature branch',
  });
  expect(feature.jobs['checks']?.outputs).toEqual({ tag: '${{ steps.feature.outputs.tag }}' });
  expect(step('feature.yml', 'publish', 'Publish candidate package').env?.['RELEASE_TAG']).toBe(
    '${{ needs.checks.outputs.tag }}',
  );
  expect(develop.jobs['publish']?.needs).toBe('checks');
  expect(main.permissions).toEqual({ contents: 'read' });
  expect(Object.keys(main.jobs).sort()).toEqual(['checks', 'coverage']);
  expect(main.jobs['checks']?.if).toBe("github.event_name == 'push' && github.ref == 'refs/heads/main'");
  expect(feature.jobs['checks']?.name).toBe('Verify changes');
  expect(develop.jobs['publish']?.if).toBe("github.actor != 'nixage-ezra-release[bot]'");
  expect(stable.permissions).toEqual({ contents: 'read' });
  expect(Object.keys(stable.jobs)).toEqual(['publish']);
  expect(stable.jobs['publish']?.environment).toBe('npm-stable');
  expect(stable.jobs['publish']?.permissions).toEqual({ contents: 'read', 'id-token': 'write' });
});

it.each(['patch', 'minor', 'major'])('exposes a manual %s preparation with a fixed increment', (increment) => {
  const workflow = readWorkflow(`prepare-${increment}.yml`);

  expect(workflow.name).toBe(`Prepare ${increment}`);
  expect(workflow.on).toEqual({ workflow_dispatch: null });
  expect(workflow.permissions).toEqual({ contents: 'read' });
  expect(workflow.jobs).toEqual({
    prepare: {
      uses: './.github/workflows/prepare-release.yml',
      with: { increment },
      secrets: { EZRA_RELEASE_APP_PRIVATE_KEY: '${{ secrets.EZRA_RELEASE_APP_PRIVATE_KEY }}' },
    },
  });
});

it('shares one main-only release job and queue across the manual workflows', () => {
  const workflow = readWorkflow('prepare-release.yml');

  expect(Object.keys(workflow.on)).toEqual(['workflow_call']);
  expect(workflow.on['workflow_call']?.inputs).toMatchObject({ increment: { type: 'string', required: true } });
  expect(workflow.on['workflow_call']?.secrets).toEqual({ EZRA_RELEASE_APP_PRIVATE_KEY: { required: true } });
  expect(workflow.permissions).toEqual({ contents: 'read' });
  expect(Object.keys(workflow.jobs)).toEqual(['prepare']);
  expect(workflow.jobs['prepare']).toMatchObject({
    if: "github.event_name == 'workflow_dispatch' && github.ref == 'refs/heads/main'",
    environment: 'release-prepare',
    concurrency: { group: 'prepare-stable-release', queue: 'max' },
  });
  expect(workflow.jobs['prepare']?.permissions).toBeUndefined();
  expect(workflow.jobs['prepare']?.steps?.[0]?.with).toMatchObject({
    ref: '${{ github.sha }}',
    'fetch-depth': 0,
    'persist-credentials': false,
  });
});

it('uploads the successful Main checks Cobertura report to Codecov without a stored token', () => {
  const { jobs } = readWorkflow('main.yml');

  expect(jobs['checks']?.permissions?.['id-token']).toBeUndefined();
  expect(jobs['coverage']).toMatchObject({
    needs: 'checks',
    permissions: { contents: 'read', 'id-token': 'write' },
    steps: [
      { uses: 'actions/checkout@v7', with: { 'persist-credentials': false } },
      { uses: 'actions/download-artifact@v8', with: { name: 'test-reports', path: 'test-artifacts/jest/' } },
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
  expect(jobs['coverage']?.steps?.[2]?.uses).toMatch(/^codecov\/codecov-action@[0-9a-f]{40}$/);
  expect(jobs['coverage']?.if).toBeUndefined();
});

it('validates the committed release before requesting the app token or pushing any refs', () => {
  const { jobs } = readWorkflow('prepare-release.yml');
  const steps = jobs['prepare']?.steps ?? [];
  expect(steps.filter(({ name }) => name && !name.includes('reports')).map(({ name }) => name)).toEqual([
    'Bump release version',
    'Commit release version',
    'Check release commit',
    'Create release app token',
    'Push release commit',
  ]);
  for (const name of ['Check release commit', 'Create release app token', 'Push release commit']) {
    const releaseStep = steps.find((candidate) => candidate.name === name);
    expect(releaseStep?.if).toBeUndefined();
    expect(releaseStep?.['continue-on-error']).toBeUndefined();
  }
  expect(step('prepare-release.yml', 'prepare', 'Check release commit').run).toBe(
    step('main.yml', 'checks', 'Run checks').run,
  );
  expect(steps.find(({ id }) => id === 'release-token')).toMatchObject({
    uses: 'actions/create-github-app-token@v3',
    with: {
      'client-id': '${{ vars.EZRA_RELEASE_APP_CLIENT_ID }}',
      'private-key': '${{ secrets.EZRA_RELEASE_APP_PRIVATE_KEY }}',
      'permission-contents': 'write',
    },
  });
  expect(step('prepare-release.yml', 'prepare', 'Push release commit').env).toEqual({
    GH_TOKEN: '${{ steps.release-token.outputs.token }}',
  });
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
  const bump = step('prepare-release.yml', 'prepare', 'Bump release version');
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
  const bump = step('prepare-release.yml', 'prepare', 'Bump release version');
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

  const push = step('prepare-release.yml', 'prepare', 'Push release commit');
  const result = run(push.run, env);

  expect(result.status).toBe(1);
  expect(result.stderr).toContain('Test hook rejected the prepared release tag');
  const after = run(listRefs, env);
  expect(after.status).toBe(0);
  expect(after.stdout).toBe(before.stdout);
});

it.each(['feature', 'develop'])('runs %s checks without building or transferring a candidate package', (workflow) => {
  const { jobs } = readWorkflow(`${workflow}.yml`);

  expect(
    jobs['checks']?.steps
      ?.filter(({ id }) => id !== 'feature')
      .map(({ run }) => run)
      .filter(Boolean),
  ).toEqual([
    'npm ci',
    'npm run ci:lint',
    'npm run ci:typecheck',
    'npm run ci:format:check',
    'npm run ci:test:unit:all',
  ]);
  expect(jobs['checks']?.steps?.some(({ name }) => name === 'Upload candidate package')).toBe(false);
  expect(jobs['publish']?.steps?.some(({ uses }) => uses?.startsWith('actions/download-artifact@'))).toBe(false);
  expect(jobs['publish']?.steps?.some(({ run }) => run === 'npm ci --ignore-scripts')).toBe(true);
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

it('builds, versions and publishes the bundled CLI for develop under the next tag', () => {
  const { result, commands } = publishPackage('next', { GITHUB_RUN_NUMBER: '32' });

  if (result.status !== 0) throw new Error(result.stdout + result.stderr);
  expect(readManifest('dist/ezra-ai-cli').version).toBe('0.0.5-next.32');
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
