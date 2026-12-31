---
title: Plan Review, Approval, and Execution
description: How to review a plan, get user approval, handle revisions, and resume or complete the work.
---

# Plan Review, Approval, and Execution

Agreement in `ezra-brainstorming` settles what to build. The implementation plan adds concrete tasks,
contracts, and checks, so the user reviews it separately before `ezra-executing-plans` begins work.

## Before drafting a new plan

[Ezra brainstorming](../../../../.agents/skills/ezra-brainstorming/SKILL.md) owns the record at
`ezra/brainstorms/<project-key>/<task-slug>.md` in the active profile. Requirements or a specification
can populate the record. The user resolves material choices and confirms the design.

Require a request for a plan, including one made in advance. Before drafting in a file or in chat,
`ezra-writing-plans` runs the brainstorming skill's validator with the exact slug and no flags.
Require a matching checkout and task, a version 2 record with [evidence for every criterion](design-readiness.md#evidence),
zero open material decisions and explicit design confirmation. A progress percentage cannot qualify a record.
Leave prior formats in place and choose a different slug if an old record occupies the requested path.
If the record is missing, warn the user and suggest brainstorming. On any
validation failure explain why and stop before drafting. Save the verified slug in `brainstorm` alongside
`status: draft` and pass it to review. Design confirmation and plan approval are separate decisions.

If drafting or the first review of a new plan reveals a material choice, stop and return to brainstorming.
Resolve the choice with the user, obtain confirmation of the revised design and rerun strict validation
on the updated record before continuing, even for a chat draft.

## Existing plans

Select an exact, readable file or chat plan before review, execution or resume. If absent or explicitly
unavailable, explain why and ask for the plan or suggest `ezra-writing-plans`. Ask which version to use if
ambiguous. Stop before delegating, giving a verdict, changing status or acting. Never substitute a similar
file, a discussion or a new draft.

Read all specifications supplied separately or linked from the plan. Ignore discussion links and exclude
old `ezra/plans/<project-key>/brainstorms/` records from discovery and reads, even when directly referenced.
Leave them untouched.

For optional context use the plan's `brainstorm` slug or, if absent, an exact slug from the request or agreed context. Never
infer it from the filename. Skip uncertain matches. From the target checkout run the brainstorming skill's
`validate-brainstorm.mjs <task-slug> --context`. Read only the path returned on exit 0. Continue silently
if missing (2) and ignore unusable records (1). Open questions remain unresolved. Report conflicts without
overriding the plan. Context never determines plan approval.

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
under `ezra/plans/` in the active Codex profile. Preserve all other fields when changing status.
`ezra-ai setup` preserves both user plans and discussion records.

| Status | When to set it | What happens next |
| --- | --- | --- |
| `draft` | A plan is new or materially revised. | Present the plan, resolve blockers and material decisions, then ask the user to approve it or request changes. |
| `approved` | The user explicitly approves the version they reviewed. | Proceed only if the developer has requested execution of this scope. |
| `in-progress` | Execution of approved work begins. | Track verified steps. Keep this status during pauses, partial runs, or blockers. |
| `completed` | All tasks and required final checks have passed. | Report the result. A request to resume does not repeat completed work. |

## Before implementation

Use [ezra-executing-plans](../../../../.agents/skills/ezra-executing-plans/SKILL.md#check-approval) to select
the plan and validate its project and recorded status before starting or resuming. The validator reads
the selected plan. It cannot establish who approved the plan or whether the content has changed since then.

Present a draft or link to it and summarize its scope, checks, and open decisions. Only the user can
approve that version. A request to write and execute a plan still requires review once the draft exists.
An earlier execution request remains valid within its stated scope after explicit approval.
Before recording approval, check that the plan still matches what the user reviewed. If the version or
scope is unclear, ask the user to clarify.

Treat a missing or unknown status as a draft. Checkboxes and statements in the plan body cannot grant
approval. On a later request, use the recorded `approved` or `in-progress` status for the same plan without
asking again. Check that the work still matches the approved scope.

### Replies to a draft

- “I approve this plan.” Record `approved`. Stop unless execution was already requested.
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

For a chat-only plan, track status, approval and progress in the conversation. If the approval record
is unavailable, present the plan for approval again.

For a saved plan the user wants left untouched, validate the file's project and status on every start
or resume. Only a successful validation allows execution. Keep progress and completion in chat without
editing the file. Chat approval cannot override a failed file check.

In read-only mode, leave all files unchanged and limit the response to the requested review or proposal.
