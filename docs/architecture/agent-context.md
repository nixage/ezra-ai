---
title: Agent Context
description: How Codex combines Ezra's installed Foundation material with project-specific instructions.
---

# Agent Context

Codex can read instructions from its active profile and from the repository. The global `AGENTS.md` block always points at resources in the Codex profile selected by [setup](../reference/cli.md#setup). Project teams maintain their own `AGENTS.md`.

## Root Instructions

The installed Ezra block links to the global guides index. Codex selects relevant guides and skills based on the task. Project instructions may link to guides maintained by the team.

Agents use their installed TOML definitions. A skill can refer to another installed skill or agent when its workflow needs one.

## Decisions and transitions

The global index points to Foundation Workflow. Each skill links to the rule at the step that uses it.
Skills can run independently. Follow requested stages in order, including advance requests. Keep internal
checks such as first-draft review separate from transitions requiring a developer decision.

Trace each material choice to its source. A general “decide yourself” resolves only the current question.
Delegating architecture covers internal responsibilities and abstractions. Require explicit authority
for public API changes, external dependencies, business rules or changes of scope. Only the developer
confirms the design and approves the specific plan.

## Planning

The brainstorming and planning skills independently resolve the same checkout key under
[separate storage roots](../reference/configuration.md#plan-storage). Brainstorming can resume a valid
unfinished version 2 record. Leave older formats untouched. Drafting requires a plan request, explicit
design confirmation, evidence for all nine required criteria, assessment of all fifteen conditional
criteria, resolution of every applicable extra criterion and zero open material decisions. Progress
percentages are informational. If a material choice emerges while drafting, return to brainstorming for a new
confirmation and repeat strict validation before continuing.

Review, execution and resume stop without an exact plan in a file or chat. Once selected, the plan's
`brainstorm` slug can supply optional context. Older plans work without it. The skills read separately
supplied and linked specifications and ignore discussion links. Execution validates the target project
and status of every saved plan, even when the user asks to keep the file unchanged.
Execution also requires a request to implement that scope.

## Conflicting Rules

When a project requirement and a global rule conflict, the agent identifies the conflict and asks which instruction to follow before changing the affected behavior.
