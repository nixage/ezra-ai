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

A planning skill uses the repository under review to select a [plan directory](../reference/configuration.md#plan-storage). The associated validator checks the file status. The execution skill also checks the project before it acts.

## Conflicting Rules

When a project requirement and a global rule conflict, the agent identifies the conflict and asks which instruction to follow before changing the affected behavior.
