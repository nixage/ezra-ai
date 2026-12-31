# Ezra

[![npm version](https://img.shields.io/npm/v/%40ezra-ai%2Fcli?style=flat&color=CB3837)](https://www.npmjs.com/package/@ezra-ai/cli)
[![Main CI](https://img.shields.io/github/actions/workflow/status/nixage/ezra-ai/ci.yml?branch=main&event=push&style=flat&label=CI)](https://github.com/nixage/ezra-ai/actions/workflows/ci.yml?query=branch%3Amain+event%3Apush)
[![Code coverage on main](https://img.shields.io/codecov/c/github/nixage/ezra-ai/main?style=flat)](https://app.codecov.io/github/nixage/ezra-ai/branch/main)
[![MIT license](https://img.shields.io/github/license/nixage/ezra-ai?style=flat&color=0969DA)](https://github.com/nixage/ezra-ai/blob/main/LICENSE)

Ezra installs shared guides, skills, and agents for your Codex profile. After setup, start a new Codex session to use
skills such as `$ezra-brainstorming`.

## Installation

Use a supported [Node.js LTS release](https://nodejs.org/en/about/previous-releases) at version `22.12.0` or later.
Install `@ezra-ai/cli` globally, verify the installed version, then preview and apply the setup changes.

```sh
npm install -g @ezra-ai/cli
ezra-ai --version
ezra-ai setup --dry-run
ezra-ai setup
```

You can also run `npx @ezra-ai/cli setup` from any directory for a one-off setup without a global install.

`setup` defaults to Codex. You can also run `ezra-ai setup --agents codex` to select it explicitly. Ezra supports
one Codex profile per user. It adds a managed block to the global `AGENTS.md` while preserving your existing text. Each
project's `AGENTS.md` defines its local rules.

## Using Skills

Skills give Codex a repeatable procedure for a task, including what to inspect, what to produce, and how to verify it.
In your project's Codex chat, type `$` to find a skill, then send its name with your request. For example,
`$ezra-analyze Explain how setup selects the active Codex profile.`

### From Idea to Implementation

1. `$ezra-brainstorming` records decisions and tracks clarity for a task. Supply an existing specification to
   prefill the record and answer any remaining material questions.
2. `$ezra-writing-plans` checks the saved brainstorm for at least 80% clarity, resolved material choices, and
   your design confirmation. Without a ready record it stops before drafting, even in chat. It reviews the first
   complete draft automatically.
3. Discuss the findings and decide any open questions in chat, then explicitly approve the current plan. Use
   `$ezra-review-plan` to request another review.
4. `$ezra-executing-plans` implements the approved plan, runs its checks, and records progress.
5. `$ezra-code-review` reviews the resulting changes for missed requirements and regressions.

Review and execution both stop if the requested plan is missing. For an existing file or chat plan,
the discussion adds context when available. Only your approval of the plan authorizes implementation.

You can also invoke a skill on its own. Use `$ezra-analyze` to investigate existing behavior, `$ezra-create-test` to write
tests, `$ezra-create-legacy-test` to capture current behavior before refactoring, and `$ezra-review-test` to review tests.
Use `$ezra-diagnose-flaky-tests` for intermittent failures and `$ezra-mutation-testing` to check which code changes the
tests catch.

## Daily Use and Updates

Ezra stores discussions in `~/.codex/ezra/brainstorms/<project-key>/` and plans in
`~/.codex/ezra/plans/<project-key>/`. Setting `CODEX_HOME` replaces `~/.codex` for both.
Old discussions nested under plans stay on disk and are ignored. In `workspace-write` mode, grant
[write access](docs/reference/configuration.md#plan-storage) only to the directories you need.

To update, install the desired version of `@ezra-ai/cli` from npm. Run `ezra-ai setup --dry-run` to preview the changes,
then run `ezra-ai setup`. If setup reports a conflict or an incomplete installation, follow the
[recovery instructions](docs/architecture/synchronization.md#interrupted-writes).

- [Setup command and installation paths](docs/reference/cli.md)
- [Codex profile](docs/reference/configuration.md)
- [Build and release](docs/development/build-and-release.md)
