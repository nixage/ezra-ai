---
title: Agent Context
description: How Codex combines Ezra's installed Foundation material with project-specific instructions.
---

# Agent Context

Codex can read instructions from its active profile and from the repository. The global `AGENTS.md` block always points at resources in the Codex profile selected by [setup](../reference/cli.md#setup). Project teams maintain their own `AGENTS.md`.

## Root Instructions

The installed Ezra block links to the global guides index. Codex selects relevant guides and skills based on the task. Project instructions may link to guides maintained by the team.

Agents use their installed TOML definitions. A skill can refer to another installed skill or agent when its workflow needs one.

## Planning

The brainstorming and planning skills independently resolve the same checkout key under
[separate storage roots](../reference/configuration.md#plan-storage). Brainstorming can resume a valid
unfinished record. Drafting a new plan requires a confirmed design with sufficient clarity and no open
material choices. If a material choice emerges while drafting, return to brainstorming for a new
confirmation and repeat strict validation before continuing.

Review, execution and resume stop without an exact plan in a file or chat. Once selected, the plan's
`brainstorm` slug can supply optional context. Older plans work without it. The skills read separately
supplied and linked specifications and ignore discussion links. Execution validates the target project
and status of every saved plan, even when the user asks to keep the file unchanged.

## Conflicting Rules

When a project requirement and a global rule conflict, the agent identifies the conflict and asks which instruction to follow before changing the affected behavior.
