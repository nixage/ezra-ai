---
name: ezra-brainstorming
description: Clarify a task with the user, record decisions and readiness, and confirm the design before planning.
---

# Brainstorm a Design

Check [requested transitions](../../../docs/foundation/general/skill-workflow.md#transitions) before moving between stages.

Keep the discussion in chat and use the user's language. When saving progress, limit writes to the task record
in the Ezra profile for the current checkout. In a read-only or chat-only request, keep the working record in chat.

## Open the task record

Choose the exact task slug, using lowercase letters, digits and single hyphens. Include the task ID when
known, as in `em-5142-import`. Reuse it on resume. Ask the user to disambiguate multiple matches.

Run the [brainstorm directory resolver](scripts/resolve-brainstorm-directory.mjs) from the target checkout.
The record belongs at `<returned-directory>/<task-slug>.md` under the active profile's `ezra/brainstorms/`.
Use the absolute paths of the scripts beside this installed `SKILL.md`. Run the
[record validator](scripts/validate-brainstorm.mjs) before opening the record and again before **every** save.

```sh
node "<installed-ezra-brainstorming>/scripts/resolve-brainstorm-directory.mjs"
node "<installed-ezra-brainstorming>/scripts/validate-brainstorm.mjs" "<task-slug>" --context
```

- **0** — Resume only the file printed on stdout. Update only that same verified record. If the target
  changes or a file appears during creation, stop and report the change.
- **2** — The record is absent. Only for a new discussion with writes allowed, create missing directories,
  repeat the check and, if it still returns 2, create the file exclusively (e.g. Node's `wx` flag).
  If an existing record disappears during an update, stop and report it.
- **1** or any unexpected failure — Report the reason and stop before reading or writing the record.
  For a legacy format conflict, suggest a different slug. Never overwrite, migrate or delete the old file.

Never open or update old discussions nested under plans. In chat-only or read-only mode create no files or
directories. Use the [brainstorm template](assets/brainstorm.md) with `project` set to the basename of the
resolved directory and `task` to the slug. Read the [readiness rules](../../../docs/foundation/design/design-readiness.md)
before filling the record. Keep the requested follow-up stages with the task so a later session can resume.

## Understand the problem

Apply the [decision rules](../../../docs/foundation/general/decision-making.md) to the request, specification,
earlier answers and project evidence. Check relevant code, tests and guides through the local documentation
index and [global index](../../../docs/readme.md). Distinguish current behavior from requested changes.
Assess all nine required and fifteen conditional criteria. Add task-specific criteria as needed.

Record the initial assessment before asking for a decision. Start with a brief overview of facts, topics
to investigate and open choices. On resume, recap agreements with their sources, current progress and the
next unresolved choice. Reuse settled requirements without asking again.

## Ask and compare

1. [Find the next question](../../../docs/foundation/design/brainstorming.md#find-the-next-question). If the
   purpose is unclear, ask about one real situation and wait before offering solutions.
2. For the most consequential open choice, [compare approaches](../../../docs/foundation/design/brainstorming.md#compare-approaches).
   If the user requested options only, stop after the comparison. Otherwise ask one focused question and
   wait for the answer. Decide directly only within [delegated or routine limits](../../../docs/foundation/general/decision-making.md#delegation).
3. [Trace the consequences](../../../docs/foundation/design/brainstorming.md#follow-an-answer) of every answer.
   Record the decision, rationale and source. If a material change reopens the design, immediately reset
   `design_confirmed` to `false` and reassess affected criteria.
4. Update the record and [report progress](../../../docs/foundation/design/design-readiness.md#progress-and-confirmation)
   after every answer. Show the decision, closed/total fraction, rounded percentage and open decision count.
   Explain decreases. Ask a follow-up when the answer exposes a new choice and wait.
5. Summarize and confirm each substantial part before moving on. Name the next topic. Repeat until the
   open choices and remaining criteria are resolved.

## Confirm the design

Check [evidence](../../../docs/foundation/design/design-readiness.md#evidence) in each matching section.
Resolve omissions, unsupported assumptions and conflicting interpretations before asking for approval.
Only with all applicable criteria closed and zero open decisions, present the full design, sources,
trade-offs, scope, exclusions, constraints and observable success and failure examples. Ask the developer
to confirm or correct this version and wait. Record explicit confirmation and set `design_confirmed: true`
only after it arrives. Report final progress, path and exact slug.

For a chat-only or read-only discussion, report confirmation in chat and explain that drafting requires
a saved record. Otherwise follow the [plan workflow](../../../docs/foundation/design/plan-workflow.md#before-drafting-a-new-plan).
If a plan was already requested, proceed to strict validation and planning. Otherwise stop at confirmation.
