# Repository Guidelines

## Project Structure

Ezra is an npm workspace that installs shared guides, skills, and agents into a Codex profile.

- `packages/cli/bin/` contains the `@ezra-ai/cli` entry point, setup command, and related modules. Test helpers, resource fixtures, and package tests live in `packages/cli/testing/`.
- `packages/cli/resources/` contains the resources bundled in `@ezra-ai/cli`. Put cross-stack guidance in `foundation/` and technology-specific guidance in the corresponding module. Each topic groups guides in `knowledge/`, skills in `skills/<name>/SKILL.md`, and agents in `agents/`.
- `docs/` contains the toolkit’s architecture, development, and reference guides. Use the [documentation index](docs/readme.md) and [contribution guide](CONTRIBUTING.md) to find the relevant instructions.

## Development Commands

Run commands from the repository root. Use the Node.js version in `.nvmrc` and install dependencies with `npm ci`.

- `node packages/cli/bin/index.mjs --help` runs the CLI from source.
- `npm run lint`, `npm run typecheck`, and `npm run format:check` check lint rules, types, and formatting.
- `npm test` runs the Jest suite, including checks for Markdown resources and links.
- `npm run build:packages:all` builds the published package into `dist/ezra-ai-cli/`.

## Coding and Resource Style

Use two spaces, LF line endings, and a final newline. Write CLI modules as Node.js ESM (`.mjs`) and use kebab-case for multiword filenames. Follow the workspace’s Prettier and Oxlint configuration. Give guides and skills YAML frontmatter. Prefix shipped skill names with `ezra-`, match each skill’s `name` to its directory, and use relative links between resources.

## Testing

Name Jest specs `*.spec.ts` and place module specs beside the code they exercise. Test observable CLI behavior with temporary user and Codex profiles. For CLI or packaged resource changes, use the [packaged CLI test](docs/development/build-and-release.md#test-the-packaged-cli) to verify installation from built archives. CI collects coverage.

## Commits and Pull Requests

Use a task-keyed branch such as `feature/ez-42-resource-links` and a Conventional Commit subject such as
`fix(ez-42): preserve resource links`. Use `chore(release): v<version>` for release commits. In the GitHub pull request,
link the task and describe the problem, the change, and the checks you ran. Include a minimal reproduction where
relevant and report any verification gaps.
