---
title: Codex Profile
description: How Ezra selects a Codex profile and where it stores discussions, plans and global resources.
---

# Codex Profile

Ezra selects the active Codex home from `CODEX_HOME`, falling back to `~/.codex`. Set `CODEX_HOME` to an absolute path with no leading or trailing whitespace so setup and both directory resolvers select the same profile. Setup trims the value before checking that it is absolute. Each resolver uses the supplied value as-is and resolves it against the working directory if it is relative. Ezra uses this home for shared agents, documentation, installation state, global instructions, discussions, and plans. Shared skills always live in the OS user's `~/.agents/skills/`.

## Profile Ownership

The first setup records one Codex home for Ezra under that OS user before it writes resources. Use that home when running setup and opening Codex sessions. A later setup targeting another home reports the owner recorded in `~/.agents/.ezra-owner.json` and performs no writes.

## Local Instructions

Put repository-specific rules in the project's `AGENTS.md`. In the selected profile's global `AGENTS.md`, Ezra owns only the text between the `ezra-ai:start` and `ezra-ai:end` markers. An active `AGENTS.override.md` blocks setup because Codex would use those instructions ahead of the Ezra block.

## Plan Storage

The active Codex profile holds two user-managed directories.

| Record | Path relative to the profile |
| --- | --- |
| Discussion | `ezra/brainstorms/<project-key>/<task-slug>.md` |
| Implementation plan by default | `ezra/plans/<project-key>/<plan-name>.md` |

Both resolvers require `git` on `PATH` and derive the same project key from the canonical Git root,
or the canonical working directory outside Git. Separate checkouts with the same name have different keys.
Old records in `ezra/plans/<project-key>/brainstorms/` stay on disk. Skills ignore them and setup leaves them
in place without migration.

A new discussion uses `schema_version: 2`. For an older format in the active directory, use a different
slug and preserve the original file. Review or execution of an existing plan needs no migration.

Every new plan, including a chat draft, requires a request and a saved discussion for the same checkout
and task. All nine required criteria and every applicable conditional or extra criterion need evidence.
Assess all fifteen conditional criteria and explain exclusions. Unknowns, assumptions and open material
choices block completion regardless of percentage. Record the limits and outcome of delegated choices
under the [decision rules](../architecture/agent-context.md#decisions-and-transitions). The developer
must explicitly confirm the design. The discussion’s exact slug goes in the plan's
`brainstorm` field, so renaming the plan preserves the association. Review and execution require a specific
plan in a file or chat and stop if it is missing. For an existing plan, discussion context is optional.
Execution checks the project and status of every saved plan. If the file must stay unchanged, progress
is recorded in chat. For plans that exist only in chat, the conversation serves as the approval record.

In `workspace-write` mode, start a session from the repository with access to both directories when you
intend to save discussions and plans.

```sh
ezra_home="${CODEX_HOME:-$HOME/.codex}/ezra"
mkdir -p "$ezra_home/brainstorms" "$ezra_home/plans" &&
  codex --sandbox workspace-write --add-dir "$ezra_home/brainstorms" --add-dir "$ezra_home/plans"
```

For brainstorming alone, grant access only to the discussion directory.

```sh
ezra_home="${CODEX_HOME:-$HOME/.codex}/ezra"
mkdir -p "$ezra_home/brainstorms" &&
  codex --sandbox workspace-write --add-dir "$ezra_home/brainstorms"
```

For narrower access, pass the existing project-specific directories instead. See the
[CLI reference](cli.md#setup) for installed files.
