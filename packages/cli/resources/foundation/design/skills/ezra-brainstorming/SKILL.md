---
name: ezra-brainstorming
description: Clarify a task with the user, record decisions and readiness, and confirm the design before planning.
---

# Brainstorm a Design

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

Never open or update old discussions nested under plans. In chat-only or read-only mode create no files or
directories. Use the [brainstorm template](assets/brainstorm.md) with `project` set to the basename of the
resolved directory and `task` to the slug. Record the initial assessment before asking for the first missing
decision. Start from the requirements, specification, project and conversation.

## Understand the problem

Start with the request, earlier decisions, and any material the user provided. In an existing project, inspect
the relevant code and tests. Find applicable guides through the local documentation index and the
[global index](../../../docs/readme.md). Explain how the current behavior affects the proposed change.
Preserve decisions the user has already made.

If the purpose is unclear, ask one open question about a real situation the user wants to improve. End the turn
there. Let them describe the outcome in their own words before suggesting answers or solutions.

Ask one focused question at a time, starting with the unresolved choice that would most affect the outcome.
For a material choice, explain the options and consequences and wait for the user's answer. Choices that change
behavior, scope, compatibility, or side effects belong to the user. Routine, reversible choices within agreed
boundaries can be made by the agent. Verify facts in the project and distinguish them from user decisions.

Use a concrete case to expose a hidden decision. For example, if an import must report invalid rows, ask
“A file contains 99 valid rows and one invalid row. After the import, which records should be visible?”
If the valid rows are saved immediately, the design must account for them when the user retries.

## Compare approaches

Compare two or three viable approaches against the same constraints. Show how each would handle the user's
example, what it costs, and where it falls short. Recommend one and explain why. If only one approach fits,
explain which constraint rules out the alternatives.

If the user only wants options, stop after the comparison. Otherwise, let them choose unless they delegated
the decision. For a larger design, confirm one part at a time and carry corrections forward.

## Update the readiness assessment

Assess the goal, expected behavior, scope and exclusions, constraints and compatibility, and observable success
criteria. Set a dimension's `*_confirmed` field to `true` when its evidence is sufficient to plan that part.
Record the evidence in the matching section. Set `clarity` to 20 times the number of confirmed dimensions and
count unanswered material choices in `open_material_decisions`.

After each answer, record the decision and its source, update the score and open choices, and show the current
percentage in chat. While the score is below 80 or a material choice remains, ask the next question that would
change the design. Leave unanswered choices open until the user resolves them.

## Check and agree on the design

Summarize the goal, scope and exclusions, constraints, chosen approach, and reasons for the choice. Include
an observable example of success and any important failure behavior. Distinguish confirmed decisions from
your assumptions and open questions.

Read the proposal as someone who must plan the work without the conversation. If two reasonable interpretations
would lead to different outcomes, show where they diverge and resolve that question before seeking approval.

When `clarity` is at least 80 and `open_material_decisions` is zero, show the design summary and ask the user to
confirm or correct it. Set `design_confirmed` to `true` only after the user confirms this design. If a material
change reopens the design, reset `design_confirmed` to `false` and reassess the affected dimensions and choices.

For a saved record, write the confirmation and show the path and task slug. For a read-only or chat-only request,
show the confirmation in chat and explain that planning requires the saved record. Stop at the agreed design. The
[plan workflow](../../../docs/foundation/design/workflow.md) uses the record when the user requests an
implementation plan. The user reviews and approves the plan separately.
