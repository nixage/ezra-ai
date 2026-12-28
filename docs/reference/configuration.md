---
title: Codex Profile
description: How Ezra selects a Codex profile and where it stores plans and global resources.
---

# Codex Profile

Ezra selects the active Codex home from `CODEX_HOME`, falling back to `~/.codex`. Set `CODEX_HOME` to an absolute path with no leading or trailing whitespace so setup and the plan resolver select the same profile. Setup trims the value before checking that it is absolute. The plan resolver uses the supplied value as-is and resolves it against the working directory if it is relative. Ezra uses this home for shared agents, documentation, installation state, global instructions, and plans. Shared skills always live in the OS user's `~/.agents/skills/`.

## Profile Ownership

The first setup records one Codex home for Ezra under that OS user before it writes resources. Use that home when running setup and opening Codex sessions. A later setup targeting another home reports the owner recorded in `~/.agents/.ezra-owner.json` and performs no writes.

## Local Instructions

Put repository-specific rules in the project's `AGENTS.md`. In the selected profile's global `AGENTS.md`, Ezra owns only the text between the `ezra-ai:start` and `ezra-ai:end` markers. An active `AGENTS.override.md` blocks setup because Codex would use those instructions ahead of the Ezra block.

## Plan Storage

Plans live under `<Codex home>/ezra/plans/<project-key>/`. The key identifies the canonical Git root and distinguishes separate checkouts with the same name. The plan resolver requires `git` on `PATH` even outside a Git repository, where it uses the canonical working directory as the project root. Writing a plan creates the directory when needed.

The writing, review, and execution skills use the same project directory. For review or execution, a supplied path can select an existing plan. Before execution, the workflow checks both the plan's status and the target checkout.

Brainstorm records live at `<Codex home>/ezra/plans/<project-key>/brainstorms/<task-slug>.md`. The task slug
identifies a particular design within the checkout. The plan-writing skill validates that record before drafting
a new plan, including a draft shown only in chat. A read-only session can use an existing ready record.

In a `workspace-write` session, grant write access to the specific plan directory or plans root for saving
brainstorms and plans. From the repository, you can open a session with the plans root as an additional writable directory.

```sh
ezra_plans_dir="${CODEX_HOME:-$HOME/.codex}/ezra/plans"
mkdir -p "$ezra_plans_dir" &&
  ezra_plans_dir="$(cd -P -- "$ezra_plans_dir" && pwd)" &&
  codex --sandbox workspace-write --add-dir "$ezra_plans_dir"
```

For an existing plan, you can pass the project-specific subdirectory instead. See [the CLI reference](cli.md#setup) for the installed files.
