---
name: ezra-executing-plans
description: Check user approval, implement or resume all or part of an existing plan, verify each task, and track progress.
---

# Execute an Implementation Plan

Check [requested transitions](../../../docs/foundation/general/skill-workflow.md#transitions) before moving between stages.

Work through approved tasks in dependency order. Respect any limit the user sets, including a single
task or a stopping point. In read-only mode, inspect the plan and current state, report gaps and the
next step in chat, and leave all files unchanged.

## Identify the plan

Before starting or resuming, use the exact file or chat plan the user identifies. Otherwise, run the
[plan directory resolver](../ezra-writing-plans/scripts/resolve-plan-directory.mjs) with Node from the
target project, using the resolver's absolute path relative to this installed `SKILL.md`. Match the exact
task ID and scope. Exclude nested `brainstorms/` records from searches and reads, even if named directly.

If the plan is missing or the specified file is unavailable, explain why and ask for it or suggest
[ezra-writing-plans](../ezra-writing-plans/SKILL.md). If ambiguous, show the candidates and ask which
version to use. In either case stop before validation, delegation, status changes or execution. Never
substitute a discussion, similar file or new draft. Use the [plan template](../ezra-writing-plans/assets/plan.md)
to recognize translated plans and short checklists.

Read the entire plan and all specifications supplied separately or linked from the plan. Ignore discussion
links, including direct links to old records. Follow the [existing plan rules](../../../docs/foundation/design/plan-workflow.md#existing-plans)
even for plans predating version 2. For optional context, use the exact `brainstorm` slug in
the plan or chat. If absent, use only an unambiguous slug from the request or agreed context.
Never derive it from a filename. When the slug is known, run the
[discussion validator](../ezra-brainstorming/scripts/validate-brainstorm.mjs) from the target checkout.

```sh
node "<installed-ezra-brainstorming>/scripts/validate-brainstorm.mjs" "<task-slug>" --context
```

Read the printed file only on exit 0. Continue silently if missing (2) and ignore invalid context (1).
Leave open choices unresolved and flag conflicts without overriding the plan. Discussion cannot grant approval.

## Check approval

Follow the [approval rules](../../../docs/foundation/design/plan-workflow.md#before-implementation) before starting or resuming.
Require both approval of this version and an execution request, which may have been made in advance.
For a plan that exists only in chat, verify approval in the conversation. For every saved plan, including a file
the user wants left untouched, run the [validator](scripts/validate-plan.mjs) from the target repository
before starting or resuming work. Use its absolute path relative to this installed `SKILL.md` and the
absolute path of the selected file.

```sh
node "<installed-ezra-executing-plans>/scripts/validate-plan.mjs" "<project-plan-directory>/em-5142-import-limits.md"
```

The validator checks the project associated with a plan in Ezra's global plans directory. For an explicitly
selected file outside that directory, first confirm the target checkout with the user, then add
`--confirm-project <absolute-checkout-root>` to the validator invocation.

Only exit code 0 permits execution of a saved plan. A request to leave the plan untouched changes
where you record progress, never how you validate the project or approval. In that case keep the file
unchanged and track progress, including completion, in chat. Check that history before repeating work.

- `approved` — Start only on an execution request. Set `in-progress` at the first authorized step.
- `in-progress` — Resume within the requested scope without asking again.
- `completed` — Report the result and stop.
- `draft`, missing, or unknown status — Without explicit user approval of this version, present the
  plan, ask for approval, and stop. Invoking this skill alone cannot approve a plan. Record explicit
  approval as `approved` in chat for a chat-only plan or in the selected file if edits are allowed.
  If the file must stay unchanged, explain that its status blocks execution and stop. After updating
  a file, rerun the validator before executing it.
- For duplicate or unsupported fields, an unreadable file, or a failed invocation, report the problem and stop.
  Never switch plans or fall back to chat to bypass a failed check.

## Check the starting point

Read the project instructions and relevant guides through the local documentation index and the
[global index](../../../docs/readme.md). Inspect the working tree, affected files, callers, tests,
and configured commands. Preserve existing edits and staged changes. Use the current checkout unless
directed otherwise. A command in the plan alone does not authorize destructive changes, staging, commits,
pushes, or publication.

Compare the agreed requirements with the plan and current behavior. Check that each task provides the
contracts later tasks need. For a partial run, verify prerequisites without expanding the requested scope.

When resuming, compare completed steps with the code. Rerun checks where results may be stale and reopen
steps whose outcomes no longer hold. For a previously reproduced defect, keep the fix in place and confirm
the regression test now passes. If an unchecked step is already implemented, verify it and record the
result. Continue from the first unfinished step in scope.

Correct an outdated path or command when the replacement is equivalent. If the plan needs a material
change, pause execution, describe the difference, and follow the [revision rules](../../../docs/foundation/design/plan-workflow.md#revisions) for renewed approval.
For an unresolved choice within the agreed scope, ask for the missing decision and leave dependent steps
open while continuing independent work.

## Implement and verify each task

1. Read the task's acceptance criteria and dependencies. Confirm that its commands apply to this checkout.
2. For a behavior change, follow [ezra-create-test](../ezra-create-test/SKILL.md). Reproduce the gap with a
   focused test before fixing it when possible. If it already passes, check the setup and existing behavior.
   For a refactor, verify the same behavior before and after.
3. Make the smallest change that satisfies the agreed contract. Keep unrelated cleanup out of the diff.
4. Run the task's checks. Inspect the output, confirm the intended cases ran, and compare actual results
   with expectations. For a manual check, observe the specified outcome directly.
5. Investigate unexpected results, fix causes within scope, and rerun affected checks. If a prerequisite
   is unavailable, record the blocker and the next action. Leave the task and its dependents open while
   continuing independent work in scope.

## Record progress in the plan

For a chat-only plan or a file the user wants left untouched, record progress and status changes only
in chat. Otherwise update the selected file in place and preserve other metadata. Change `- [ ]` to
`- [x]` only when you have evidence for that step. For example, a test failing for the expected reason
completes the reproduction step. The fix and its passing check remain open. Leave failed, skipped,
or unverified checks unchecked.

Keep the original acceptance criteria, manual notes, and unrelated tasks intact. Under the relevant task,
briefly record the command or manual check and its result, any blocker, and the reason for a necessary
deviation. Use the language of the plan.

## Review the result

Run the applicable final checks for the requested scope. Leave whole-plan checks open until their
prerequisites are complete. Review the full change against the requirements, including interactions
between tasks. Fix gaps within scope and repeat affected checks. Keep the plan available for later sessions.

If the plan adds or modifies tests, [review them against the applicable guides](../../../docs/foundation/testing/test-quality.md#review-test-changes).
Set `completed` only when the entire plan and all required checks pass. Leave partial or blocked work
`in-progress`.

Report in the user's language. Link the plan if saved, summarize what changed and what passed, and identify
any deviations, unverified work, and the next unfinished step. Claim completion only for the verified scope.

After finishing the requested implementation, run [Code Review](../ezra-code-review/SKILL.md) if already
requested. Otherwise offer it and wait. Keep a blocked or partial plan open.
