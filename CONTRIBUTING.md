---
title: Contributing to Ezra
description: How to choose the right source files, verify a change, and prepare a GitHub pull request.
---

# Contributing to Ezra

Developers can open a pull request on GitHub. The toolkit owner decides which changes to accept and merge.

## Choose the Source

Create a branch from `main`, such as `feature/ez-42-resource-links`, and use a Conventional Commit subject with
scope `ez-42`. Open your pull request against `main`. If you are proposing a rule, first identify which projects
need it.

| Change                                                         | Where to edit                                                              |
| -------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Guidance that applies across technology stacks                 | [Foundation](packages/cli/resources/foundation/)                           |
| Guidance specific to a language, framework, or tool            | `packages/cli/resources/<module>/<topic>/`                                 |
| Templates for generated files                                  | [Foundation templates](packages/cli/resources/foundation/templates/)       |
| CLI commands and unit tests                                    | [`packages/cli/bin/`](packages/cli/bin/)                                     |
| Packaging and release workflow tests                          | [`packages/cli/testing/`](packages/cli/testing/)                             |
| Instructions for developing the toolkit                         | [`AGENTS.md`](AGENTS.md)                                                   |
| Toolkit development guides                                     | [`docs/`](docs/readme.md) in this repository                   |
| A product's business rules, internal libraries, or conventions | [Project instructions](docs/reference/configuration.md#local-instructions) in the consumer repository |

For changes to `ezra-ai`, follow [CLI Development](docs/development/cli.md) and update the
[CLI Reference](docs/reference/cli.md) if the public behavior changes.

## Test Foundation Changes

Run the workspace checks from the repository root. Use the [packaged CLI test](docs/development/build-and-release.md#test-the-packaged-cli) to verify Foundation resources against a temporary Codex profile. The repository's `AGENTS.md` contains project instructions and its development guides have a [documentation index](docs/readme.md).

## Write Shared Guidance

Look for an existing guide before creating one. If it already explains the rule, add your example there. Keep internal
URLs, personal information, and secrets out of shared examples.

Group guides, skills and agents by topic within each module. Guides and skills use YAML frontmatter.

- A [guide](docs/architecture/resource-structure.md#guides) explains a rule and its rationale. Put it in
  `<topic>/knowledge/`. Give it a `title` and a `description` that summarizes its contents.
- A [skill](docs/architecture/resource-structure.md#skills) describes a repeatable task. Put it in
  `<topic>/skills/<name>/SKILL.md` and link to the relevant guides. Its `name` must match the directory and be unique
  across installed skills. Its `description` summarizes the task.
- An [agent](docs/architecture/resource-structure.md#agents) defines a role a skill can delegate to.
  Put it in `<topic>/agents/<name>.toml` and give it a unique name, description and developer instructions.

Write relative links using the [resource layout](docs/architecture/resource-dependencies.md#linking-principles).
Setup rewrites shared links for the [installed locations](docs/architecture/resource-structure.md#installed-paths).

## Verify the Change

1. Reproduce the problem with a minimal example and verify that the change resolves it. For CLI changes, cover the
   affected behavior with [tests](docs/development/testing.md).
2. Run the [local checks](docs/development/build-and-release.md#build-the-packages), including `npm test` for
   Markdown-only changes. Check incoming and outgoing links, including heading anchors and external URLs.
3. For changes to the CLI or packaged resources, run the [global install test](docs/development/build-and-release.md#test-the-packaged-cli). Check `ezra-ai setup --dry-run`, setup, and the relevant links in a temporary Codex profile.

## Open a Pull Request

Review your commits and diff against the target branch. Commit the updated lockfile with any npm dependency change.

Describe the problem, show a minimal example, and explain why you changed that source. List the configurations you
tested, the results, and anything you could not verify.

For example, a pull request for the [Foundation guide on assertions](packages/cli/resources/foundation/testing/knowledge/assertions.md)
could use Jest to show why two assertions are necessary.

> An import should send one notification. If it calls `notify(2)` and then `notify(0)`, `toHaveBeenCalledWith(2)` still
> passes. Adding `toHaveBeenCalledTimes(1)` catches the extra call. Both assertions pass once the duplicate notification
> is removed.
