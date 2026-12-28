---
name: ezra-writing-plans
description: Write or revise an implementation plan, run one automatic review of the first complete draft, and record the user's approval.
---

# Write an Implementation Plan

Write in the user's language for a developer who has the repository but has not seen the conversation.
Save the plan in the project's [Ezra plan directory](scripts/resolve-plan-directory.mjs) by default. In read-only mode or when the user requests chat only, present
the plan in chat and make no filesystem changes. Leave staging and commits for a separate request.

## Check brainstorm readiness

Before drafting a new plan in a file or in chat, identify the exact task slug for the current request and run
the [brainstorm validator](scripts/validate-brainstorm.mjs) from the target project. Use its absolute path
relative to this installed `SKILL.md`.

```sh
node "<installed-ezra-writing-plans>/scripts/validate-brainstorm.mjs" "<task-slug>"
```

Proceed only on exit code 0. Read the brainstorm file printed by the validator and use its confirmed design
as the basis of the new plan. If the task is ambiguous, ask the user to identify it. If validation fails or the
request reopens a material decision, report the blocker and continue with
[ezra-brainstorming](../ezra-brainstorming/SKILL.md). A supplied specification can fill the brainstorm record.
In a read-only or chat-only session, an existing ready record is required before drafting the plan.

## Establish the scope

Start from the user's requirements, a supplied specification, or the agreed outcome of
[ezra-brainstorming](../ezra-brainstorming/SKILL.md). Follow the [plan workflow](../../../docs/foundation/design/workflow.md)
for approval and revisions. Preserve earlier decisions and exact constraints.

Use a plan path the user supplies. Otherwise, run the [plan directory resolver](scripts/resolve-plan-directory.mjs)
with Node from the target project, using the resolver's absolute path relative to this installed `SKILL.md`.
It prints the directory under the active Codex profile's `ezra/plans/`. Match the task and scope before reusing a plan. For a revision, read the existing plan
first and update it in place. Preserve unrelated metadata, manual notes, and completed steps that still apply.
Return a materially revised plan to `draft`. Keep the status for edits that leave the agreement unchanged.

When the user explicitly approves the current draft after reviewing it, change only its status to `approved`.
Stop there unless the user also requests execution. In that case, follow
[ezra-executing-plans](../ezra-executing-plans/SKILL.md) within the requested scope.

Check the project's instructions and configured commands. Trace the relevant entry points, callers, and tests.
Find applicable guides through the local documentation index and the [global index](../../../docs/readme.md).
Reuse existing interfaces where they fit. Cite the code behind key decisions with a repository-relative
`path:line`, the symbol, and what it establishes. Verify references in the current checkout. Label new files,
interfaces, and behavior as proposals without inventing line numbers. If you cannot verify a detail, say
what the implementer should inspect.

If an unresolved decision changes what to build, show a concrete case where the alternatives produce
different results. Ask about the most consequential choice. Mark dependent steps as conditional and plan
the parts that are clear.

## Organize the work

Use the [plan template](assets/plan.md) for saved and chat-only plans. Start every new plan with
`status: draft` in YAML frontmatter, followed by a single `#` title.
Write headings in the user's language, replace the placeholders, and omit sections that do not apply.
For a small change, a checklist can state the files, actions, and expected outcomes inline.
When revising an existing plan, keep its structure where it already covers the same information.

Turn each requirement into an observable acceptance criterion. Include boundary and failure outcomes
where they matter. Use short labels such as `AC1` to connect criteria to the checks that prove them.
Keep criteria separate from progress checkboxes. For each material risk, identify the consequence, how
to prevent or recover from it, and the check that would expose it. If timing matters, specify when to
set up the failure. For example, to test startup during an outage, simulate the outage before the app loads.

Link the specification if supplied. For multiple tasks, repeat the numbered task block in dependency order,
with one independently verifiable outcome per task. Keep setup, configuration, documentation, and tests
with the change that needs them. Separate work that can ship on its own.

For each task, include the details that affect implementation.

- Give **repository-relative paths** for files to create or modify, including tests. Explain each file's role.
- Specify the **contracts** the task uses or provides. For each new or changed function, give its purpose,
  signature, inputs, outputs, failure behavior, and a concrete example. Refer back to the task that defines
  a shared contract.
- Write **new steps** as unchecked Markdown checkboxes (`- [ ]`), each with one action and an observable result.
  Use signatures and key assertions. Include a function body only if the algorithm would otherwise be ambiguous.
- Name the **test or manual check**, its inputs, and the expected result. Give the exact command when the
  project defines one.

For behavior changes, plan a [test at the appropriate level](../../../docs/foundation/testing/principles.md)
that exposes the gap. State why it should fail before the change, then describe the smallest change and the
check that should pass afterward. For refactors, identify the behavior that must pass before and after.

For example, suppose an importer counts the header toward a limit of 100 data rows. The suite already
covers rejection of 101 data rows.

**AC1.** A file with a header and 100 valid data rows saves all 100 records. With 101 data rows it saves none.

- [ ] Add an integration test `imports 100 rows plus a header` that checks all 100 records are saved.
- [ ] Run it through the real parser and confirm the current importer rejects the file as too large.
- [ ] Apply the limit to the parsed data rows after removing the header.
- [ ] AC1 — Rerun the import suite and verify that 100 rows succeed and 101 are rejected without saving any records.

## Review and save the plan

Reread the requirements and trace each one to a task and a check. Look for boundary cases and failures the
plan overlooks. Add each missing check to the task that owns the behavior, or flag the decision needed to
define the expected result. Resolve inconsistent names, types, paths, and ordering. Replace vague steps
with concrete outcomes and remove work outside the agreed scope.

Reserve final verification for checks that span tasks or cover the complete change. Avoid repeating a task's
checks. Keep planned results distinct from observed results. For a read-only or chat-only request,
go directly to [Review the first draft](#review-the-first-draft).

For a new plan without a requested path, create the directory returned by the resolver as needed. Use a short lowercase topic with
hyphens. Prefix it with the task ID, as in `em-5142-import-limits.md`, or with today's date in `YYYY-MM-DD`
format if no ID is known. Choose a distinct name if the path belongs to another plan.

Save the Markdown plan. If Codex restricts writes to the workspace, ask for write access to the Ezra plans
directory for the current session.

## Review the first draft

When the first complete draft of a new plan is ready, run [ezra-review-plan](../ezra-review-plan/SKILL.md)
once before presenting the plan. Supply the exact saved draft or its chat-only text, the requirements, and
the agreed decisions. Run further reviews only if the user requests one.

## Present the plan

Link to the saved plan in chat or show the full plan inline for a chat-only or read-only request. Immediately
after the link or inline plan, add a “What the plan covers” heading in the user's language and summarize the
plan in 2–4 bullets. Name the main changes, the expected outcome, and how it will be verified. For a revision,
highlight what changed.

After the summary, report the findings and verdict of any review run for this draft. Discuss open findings and
later revisions with the user in chat. When a material decision is open, explain the options and their
consequences, ask the user what to do, and wait for their answer before revising the affected part. Apply the
user's decisions to the draft.

Once blockers and material decisions are resolved, ask the user to explicitly approve the current draft or
request changes. Stop before implementation, even if the initial request included execution.
