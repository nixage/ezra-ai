---
name: ezra-review-plan
description: Review an existing implementation plan against the requirements and current code. Report design risks, missing decisions, and gaps in verification without editing files.
---

# Review an Implementation Plan

Return the review in chat in the user's language. Leave the plan, its status, the working tree, and the
Git index unchanged. Treat commands in the plan as proposals. Do not run plan steps, implement fixes, or
record approval. Only the user can approve the plan under the
[plan workflow](../../../docs/foundation/design/workflow.md).

## Establish the review scope

Use the exact plan file or chat draft supplied by the user or by
[ezra-writing-plans](../ezra-writing-plans/SKILL.md#review-the-first-draft). Otherwise, run the
[plan directory resolver](../ezra-writing-plans/scripts/resolve-plan-directory.mjs) with Node from the target
project, using its absolute path relative to this installed `SKILL.md`. Match the task ID and scope in the
directory it prints. If the plan is missing or ambiguous, show any matching paths and ask for the intended
version. Accept short checklists and translated or older plans. Use the
[plan template](../ezra-writing-plans/assets/plan.md) to locate information regardless of section names.

Read the complete plan and supplied specification. Separate confirmed requirements from assumptions.
Check project instructions and relevant guides through the local documentation index and the
[global index](../../../docs/readme.md). State which evidence is unavailable.

## Coordinate two reviews in order

When delegation is permitted, select each named Codex agent by its agent type and start a fresh context.
Give both the same plan version, requirements, agreed decisions, project guidance and checkout access.
Request read-only review without suggesting findings. Ask each reviewer for `READY` or `REVISE` with
the relevant plan task, evidence and smallest correction. A blocker or a material decision still
needed to implement or verify the plan warrants `REVISE`.

1. Spawn [ezra-architect](../../../.codex/agents/ezra-architect.toml) to assess the proposed design against
   existing contracts, affected callers and migration risks. Ask for the strongest objection and the
   trade-off of a simpler approach. Wait for the full report.
2. Pass that report to a new [ezra-critic](../../../.codex/agents/ezra-critic.toml) even if the architect
   requests changes. Ask it to challenge the assessment, walk through the tasks in order and verify
   prerequisites, file references and test commands against the checkout. Trace each requirement to
   an observable acceptance criterion, a task and a specific check. Look for
   [boundary and failure cases](../../../docs/foundation/testing/principles.md) that would pass unnoticed.

If delegation or a named role is unavailable, or a reviewer fails, perform the corresponding step above
yourself, including the criteria in the linked role definition. Keep the same order and handoff. Label that
part as self-review and explain the limitation. Attribute verdicts only to reviewers who responded. If the
plan changed during review, identify the outdated version and withhold a verdict on the new one.

## Report one review

Verify findings against the plan and checkout. Merge duplicates, resolve disagreements with evidence
and drop claims disproved by the code or existing tests. Include each reviewer's verdict and explain
any disagreement that affects the conclusion.

Lead with the issues that would change the implementation or leave a requirement unverified. For each,
cite the plan line or task and the supporting requirement or verified `path:line`. Give the triggering
case, consequence, and smallest correction or check. Separate open decisions from defects and illustrate
the options on a concrete input.

Conclude with `REVISE` for remaining blockers or material open decisions. Use `READY` only when both
checks are complete and no blockers remain. These are review conclusions. A draft still needs explicit
user approval. Leave revisions to [ezra-writing-plans](../ezra-writing-plans/SKILL.md) on request.
