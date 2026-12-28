---
title: Plan Review, Approval, and Execution
description: How to review a plan, get user approval, handle revisions, and resume or complete the work.
---

# Plan Review, Approval, and Execution

Agreement in `ezra-brainstorming` settles what to build. The implementation plan adds concrete tasks,
contracts, and checks, so the user reviews it separately before `ezra-executing-plans` begins work.

## Before drafting a new plan

[Ezra brainstorming](../../../../.agents/skills/ezra-brainstorming/SKILL.md) records the task's decisions and
clarity in the current checkout's brainstorm file. Requirements or a supplied specification can populate the
record. The user resolves material choices and confirms the design before planning.

`ezra-writing-plans` runs its brainstorm validator before drafting a new plan. The record must match the current
checkout and task, have at least 80% clarity, have zero open material decisions, and record the user's design
confirmation. If validation fails, continue clarifying the design. A ready record allows the agent to draft a
plan. The user separately approves that plan before implementation.

When looking for an existing plan, search outside the `brainstorms/` subdirectory, which holds the task's design record.

## Plan review

`ezra-writing-plans` automatically runs [ezra-review-plan](../../../../.agents/skills/ezra-review-plan/SKILL.md)
once for the first complete draft. The user can request a review of an existing plan or a later revision.
First, `ezra-architect` checks the design and trade-offs. Then `ezra-critic` receives the architecture review,
checks the order of work and looks for requirements the proposed tests could miss. The skill reports
verified findings together in chat and identifies any checks it had to perform as self-review.

`REVISE` means a blocker or material decision remains. `READY` means the review found no remaining
blockers. Discuss findings in chat and get the user's decision on material choices before revising the affected
parts. Each verdict applies to the reviewed draft. The user explicitly approves the current version.

## Plan status

Keep a single top-level `status` in the plan's opening YAML frontmatter, as in `status: draft`.
The standalone validator reads simple `key: value` fields, one per line. Keep structured details in
the plan body. Duplicate fields, nested data, and multiline values stop validation.

The skills maintain the status in the user's plan. By default, each checkout has its own plan directory
under `ezra/plans/` in the active Codex profile. `ezra-ai setup` preserves user plans.

| Status | When to set it | What happens next |
| --- | --- | --- |
| `draft` | A plan is new or materially revised. | Present the plan, resolve blockers and material decisions, then ask the user to approve it or request changes. |
| `approved` | The user explicitly approves the version they reviewed. | Wait for an execution request unless the user included one with approval. |
| `in-progress` | Execution of approved work begins. | Track verified steps. Keep this status during pauses, partial runs, or blockers. |
| `completed` | All tasks and required final checks have passed. | Report the result. A request to resume does not repeat completed work. |

## Before implementation

Use [ezra-executing-plans](../../../../.agents/skills/ezra-executing-plans/SKILL.md#check-approval) to select
the plan and validate its project and recorded status before starting or resuming. The validator reads
the selected plan. It cannot establish who approved the plan or whether the content has changed since then.

Present a draft or link to it and summarize its scope, checks, and open decisions. Only the user can
approve that version. A request to write and execute a plan still requires review once the draft exists.
Before recording approval, check that the plan still matches what the user reviewed. If the version or
scope is unclear, ask the user to clarify.

Treat a missing or unknown status as a draft. Checkboxes and statements in the plan body cannot grant
approval. On a later request, use the recorded `approved` or `in-progress` status for the same plan without
asking again. Check that the work still matches the approved scope.

### Replies to a draft

- “I approve this plan.” Record `approved` and stop.
- “I approve this plan. Implement task 1.” Record approval and use `ezra-executing-plans` for task 1 only.
- “Run the plan.” Ask for approval before changing files or running plan steps. The request alone does
  not establish approval.

## Revisions

Return the plan to `draft` if a revision changes scope, expected behavior, contracts, acceptance criteria,
or the agreed approach. Preserve notes and verified work that still applies. Show what changed and wait
for approval of the revised plan before starting or resuming implementation.

Keep the current status for wording fixes, equivalent path or command corrections, and progress updates.
For example, correcting the test directory keeps approval. Changing an import from all-or-nothing to
partial success requires approval of the revised draft.

## Plans in chat

For a chat-only plan or a file the user wants left untouched, track the same status and explicit approval
in the conversation. If that record is unavailable, present the plan for approval again. In read-only mode,
leave all files unchanged and limit the response to the requested review or proposal.
