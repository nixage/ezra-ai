---
title: Design Readiness
description: Read when opening a discussion, assessing criteria, reporting progress or verifying a design before planning.
---

# Design Readiness

Use the [record template](../../../../.agents/skills/ezra-brainstorming/assets/brainstorm.md).
Keep the flat header and the exact section keys in English. Write explanations in the developer's
language. Each criterion has one status and a matching level-two section. Record the outcome and
[its source](../general/decision-making.md#trace-the-source) for every material decision in that section.
A single answer can close several criteria. One criterion may need several answers.

## Required criteria

Assess all nine. A new product can explicitly record that it has no prior behavior.

| Criterion | What must be clear |
| --- | --- |
| Problem | Who encounters the problem, under what conditions and why it matters |
| Goal | The intended outcome |
| Current behavior | What happens today, including relevant side effects |
| Expected behavior | What should happen after the change |
| Scope | Which flows and consumers are included |
| Exclusions | What stays outside the change |
| Constraints | Which limits and existing rules apply |
| Approach | The selected approach and why it fits |
| Success criteria | Observable checks that distinguish success from failure |

## Conditional criteria

Assess all fifteen, including applicability. Keep uncertain items open until investigated.

| Criterion | When it applies |
| --- | --- |
| Architecture | System structure changes |
| Ownership | Responsibilities move between components |
| Public contracts | An API, interface or public method changes |
| Compatibility | Existing consumers depend on the behavior |
| Dependencies | A dependency is added or changed |
| Data model | Data shape or storage changes |
| Migration | Existing state must transition to a new representation |
| Failure behavior | An operation can fail or partially succeed |
| Edge cases | Boundaries or ambiguous inputs can change the result |
| Security | Access, authorization or sensitive data is involved |
| Performance | The approach can affect latency, throughput or resource use |
| Concurrency | Operations may overlap |
| UX | User interaction changes |
| Testing strategy | The verification approach needs agreement |
| Rollout and rollback | Deployment or recovery needs coordination |

For a task-specific concern, add a unique lower snake case key such as `criterion_extra_retry` to
the header and a matching `## criterion_extra_retry` section. Use the same rules as for conditional
criteria. Keep all base fields even if an extra criterion refines one.

## Evidence

Start with `schema_version: 2`, all criteria `unknown` and `design_confirmed: false`. Use one plain
scalar per header line. In the body use the following exact labels at the start of separate lines,
with a space and a nonempty value on the same line. Keep examples inside fenced code blocks.

| Status | Evidence and effect |
| --- | --- |
| `unknown` | State what needs investigation. Blocks confirmation. |
| `assumed` | Describe the assumption and how to resolve it. Blocks confirmation. |
| `confirmed` | Give the outcome and a `Source:` for each decision. Counts as closed. |
| `delegated` | Give the explicit grant and limits in `Delegation:` and the selected outcome and rationale in `Choice:`. Counts as closed once both are known. |
| `not-applicable` | Give a `Reason:` explaining why this conditional or extra criterion cannot affect the task. Exclude it from the count. Required criteria cannot use this status. |

For example, with architecture delegated, retry behavior settled and no persistent schema change,
the corresponding sections can read as follows.

```md
## criterion_architecture

Delegation: The developer assigned internal service boundaries to the agent.
Choice: Keep duplicate detection in the importer so all callers share one rule.

## criterion_extra_retry

Skip IDs already saved by this import.
Source: Developer's answer about uploading the corrected file.

## criterion_migration

Reason: The existing unique ID and storage format remain unchanged.
```

A recommendation alone cannot close a criterion. If a grant lacks a choice or an exclusion lacks
evidence, keep the item open and correct its status before counting. Validate the meaning and authority
of every source yourself. The standalone validator checks structure and presence only.

## Progress and confirmation

Count all required, conditional and extra criteria except justified exclusions. Include undecided
applicability until resolved. Divide the evidenced closed count by that total and round to the nearest
whole percent. Count distinct unresolved material decisions separately in `open_material_decisions`
and list them in the body. A percentage never authorizes planning.

For example, with seven justified exclusions and twelve closed criteria, report
“12/17 · 71% · Open decisions — 3”. A newly suspected concurrency issue reopens a conditional
criterion as `assumed`. Explain that simultaneous retries now need investigation and show
“12/18 · 67%”. If verified serialization rules out overlap, document the reason, mark it
`not-applicable` and return to “12/17 · 71%”. Recount decisions independently each time.

Before asking for final confirmation, inspect each section for the required evidence, close every
applicable criterion and resolve every material decision. Record the developer's explicit response
in the body and set `design_confirmed: true` only for that version. A material change resets this
flag and reopens affected criteria. Follow the [new plan rules](plan-workflow.md#before-drafting-a-new-plan)
before drafting.
