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

1. `$ezra-brainstorming` records decisions and their sources. Supply a specification to settle known rules.
   Ezra asks one question at a time. For example, after you choose to keep 99 valid rows, it checks what
   happens to them when someone uploads the corrected file.
2. Confirm the design and request a plan. You can request the plan in advance. `$ezra-writing-plans` checks
   the saved version 2 record even for a chat draft. All nine required criteria, the applicability of
   fifteen conditional criteria and any task-specific questions must be settled. The percentage shows progress only.
3. The first complete draft gets one automatic review. Resolve any open choices and approve the exact plan.
   Use `$ezra-review-plan` for another review.
4. `$ezra-executing-plans` requires both plan approval and a request to implement. It runs the agreed checks
   and records progress. Request `$ezra-code-review` to check the resulting change for regressions.

Delegating architecture lets Ezra decide internal responsibilities. Changes to public APIs, external
dependencies, business rules or scope need explicit authority in each area. You retain design confirmation
and plan approval. Review and execution require an exact plan. Existing plans work without discussion records.

You can also invoke a skill on its own. Use `$ezra-analyze` to investigate existing behavior, `$ezra-create-test` to write
tests, `$ezra-create-legacy-test` to capture current behavior before refactoring, and `$ezra-review-test` to review tests.
Use `$ezra-diagnose-flaky-tests` for intermittent failures and `$ezra-mutation-testing` to check which code changes the
tests catch.

## Daily Use and Updates

Ezra stores discussions in `~/.codex/ezra/brainstorms/<project-key>/` and plans in
`~/.codex/ezra/plans/<project-key>/`. Setting `CODEX_HOME` replaces `~/.codex` for both.
Older discussions, including those nested under plans, stay untouched. Start a new discussion with a
different slug if an older format occupies the same path. In `workspace-write` mode, grant
[write access](docs/reference/configuration.md#plan-storage) only to the directories you need.

To update, install the desired version of `@ezra-ai/cli` from npm. Run `ezra-ai setup --dry-run` to preview the changes,
then run `ezra-ai setup`. If setup reports a conflict or an incomplete installation, follow the
[recovery instructions](docs/architecture/synchronization.md#interrupted-writes).

If a managed file was edited by mistake, run `ezra-ai reinstall --dry-run` to see what the installed CLI
would restore. Save any edits you want to keep, then run `ezra-ai reinstall` and confirm. For example,
Ezra can restore a damaged `SKILL.md` while leaving a personal `notes.md` beside it untouched.
Regular setup protects local edits. `setup --force` only adds identical copies to Ezra's records.

- [Setup, reinstall and installation paths](docs/reference/cli.md)
- [Codex profile](docs/reference/configuration.md)
- [Build and release](docs/development/build-and-release.md)
