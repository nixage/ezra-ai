---
title: Exploring Design Choices
description: Read when a request is ambiguous, an answer changes the design or alternatives need comparison.
---

# Exploring Design Choices

## Find the next question

Trace a concrete example from input to the state visible to each participant. Look at a failure, a
retry and an overlapping request where relevant. Ask what two reasonable implementations could do
differently. Check the specification, current behavior and [known decisions](../general/decision-making.md)
before asking the developer. A criterion is a prompt for investigation, never a mandatory interview question.

If the purpose is unclear, start with a recent example of the problem and let the developer describe
success. For a precise specification, summarize what it already settles and investigate only gaps.
Separate independent choices even when both affect the same criterion.

## Follow an answer

A request to report invalid rows leaves persistence open. Ask “A file has 99 valid rows and one invalid
row. Which records should be visible after the import?” Wait. If the answer is “Keep the 99,” record that
choice and its source. Trace the corrected upload through the same flow. Unless the contract already
settles retries, ask “When the corrected file is uploaded again, what should happen to the 99 saved rows?”

Treating partial success as permission to overwrite existing edits could lose data. If the specification
already requires skipping stored IDs, apply it and cite that rule. Check whether the example exposes a
different unresolved choice, such as how to recognize an existing row without a stable ID.

## Compare approaches

Compare two or three feasible options with the same example, constraints, costs and failure cases.
For the corrected file, suppose one saved row was edited after the first upload. Skipping known IDs
preserves that edit but ignores corrections to the row. Updating all matches applies corrections but
can overwrite the edit. Both require stable identity. Recommend the approach that best meets the
stated goal and explain the trade-off. If only one approach fits, identify the constraint that rules
out the others. Respect the [limits of delegation](../general/decision-making.md#delegation).

After each choice, revisit affected criteria and dependencies. An intermediate agreement on persistence
can coexist with an open retry decision. Confirm substantial parts as you go. Before seeking final
confirmation, read the result as someone who will plan without access to the conversation.
