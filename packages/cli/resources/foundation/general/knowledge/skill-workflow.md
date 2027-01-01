---
title: Foundation Workflow
description: Read when selecting a skill, combining requests or deciding whether to continue after a result.
---

# Foundation Workflow

Start with the requested outcome. Any row can be the starting point. Read the rules linked at each step
of the skill. Use the [global index](../../readme.md) for additional guidance when the task involves
a particular technology. Apply the [decision rules](decision-making.md) when the evidence leaves a choice.

## Choose a skill

| Request | Skill and input | Result and next action |
| --- | --- | --- |
| Explain behavior, diagnose a failure or assess impact | [Analyze](../../../../.agents/skills/ezra-analyze/SKILL.md) with a question, revision and available observations | Report evidence and uncertainty. Recommend action when the findings warrant it. Offer a design discussion if a choice remains. |
| Decide what to build | [Brainstorming](../../../../.agents/skills/ezra-brainstorming/SKILL.md) with an idea or specification | Record decisions and seek design confirmation. Continue to a requested plan only after confirmation. |
| Draft a plan | [Writing Plans](../../../../.agents/skills/ezra-writing-plans/SKILL.md) with a validated design | Review the first complete draft once automatically, then present it for approval. |
| Check a plan | [Review Plan](../../../../.agents/skills/ezra-review-plan/SKILL.md) with the exact file or chat draft | Report READY or REVISE. Leave edits and approval to separate steps. |
| Implement or resume | [Executing Plans](../../../../.agents/skills/ezra-executing-plans/SKILL.md) with an approved version and requested scope | Verify and track that work. Offer Code Review or run it if requested. |
| Inspect a change | [Code Review](../../../../.agents/skills/ezra-code-review/SKILL.md) with the selected diff and requirements | Report verified findings and recommendation. Leave the change untouched. |
| Cover a requirement | [Create Test](../../../../.agents/skills/ezra-create-test/SKILL.md) with a public contract | Return cases for consultation or write and verify requested tests. |
| Capture a baseline | [Create Legacy Test](../../../../.agents/skills/ezra-create-legacy-test/SKILL.md) with the original revision | Record observations and discrepancies before any requested refactor. |
| Assess a suite | [Review Test](../../../../.agents/skills/ezra-review-test/SKILL.md) with tests and expected behavior | Show counterexamples and gaps without editing. |
| Investigate intermittent failures | [Diagnose Flaky Tests](../../../../.agents/skills/ezra-diagnose-flaky-tests/SKILL.md) with a failure and run conditions | Report comparisons. Fix and recheck only when asked. |
| Explain survivors or run mutations | [Mutation Testing](../../../../.agents/skills/ezra-mutation-testing/SKILL.md) with a report or configured runner | Return distinguishing inputs or remaining uncertainty. Change tests only within scope. |

## Transitions

Track stages requested in advance and carry their scope forward. Validators, specialist checks,
test creation as needed during implementation and the first draft review are internal steps. For a
new stage without a request, offer it and wait. Follow the [plan workflow](../design/plan-workflow.md)
for version selection, approval, revisions and resume.

For “discuss the import and then plan it,” start the plan after the developer confirms the design and
strict validation passes. Starting implementation on a READY verdict would skip plan approval.
If the developer also requested implementation in advance, approval of the reviewed version suffices
to proceed within that request. An existing approved plan can resume without a design discussion.

Keep read-only work separate from changes. A request to review and then fix a defect allows a
distinct fix step after reporting the review. Preserve the selected revision and resolve any open
behavioral choice before editing. A request for advice alone ends with the answer.
