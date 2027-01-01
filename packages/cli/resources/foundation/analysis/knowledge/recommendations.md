---
title: Evidence-Based Recommendations
description: Explain which action follows from a finding and how the advice changes when a condition is uncertain.
---

# Evidence-Based Recommendations

Connect the advice to the question. Identify the finding, the dependency or risk it exposes, the action
you recommend and why that action changes the outcome. State any significant cost or remaining exposure.
An informed decision belongs to the person responsible for the choice.

Compare realistic alternatives on the same case and constraints when the choice matters. If the evidence
supports only one course, explain the decisive constraint. Avoid adding speculative problems to justify advice.

## When evidence is incomplete

State the assumption behind a conditional recommendation. Explain your confidence in each plausible
explanation using the supporting and contrary evidence. Give the smallest check that could distinguish
them and say how the result would change the advice. Describe an unperformed check as a next step.
If no explanation has support, identify the missing observation and avoid prescribing a remedy.

## Example with code

A request fails validation outside the inclusive range 1 to 100. With only the shared error, confidence
in either specific cause is low. Check the original count if a record exists. For 101, reduce the batch
to the allowed size. For zero, determine why the selection was empty before submitting again. Splitting
a batch helps only with the upper limit and can change whether the work completes as a single operation.

## Example with requirements

A preservation goal and AC1's instruction to delete all application files leave the treatment of personal
notes unclear. If notes can share a folder with generated files, limit deletion to generated items and
add a check that a sample note survives. That requires identifying generated items. If a separate store
is guaranteed, state that boundary in AC1 and verify the note remains accessible after cleanup. The wording
supports the need for clarification. It gives no evidence that a note has already been lost.
