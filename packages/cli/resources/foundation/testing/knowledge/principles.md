---
title: Test Scenarios and Levels
description: How to turn requirements and past failures into boundary cases, properties, and tests at the right level.
---

# Test Scenarios and Levels

Start with a failure a caller would notice. An importer that rejects a valid file and one that saves half of an
invalid file break different promises. Describe each scenario through the public interface.

- **Arrange** the starting state and inputs that make the failure possible.
- **Act** through the same entry point a caller uses.
- **Assert** the result or side effect that lets the caller distinguish success from failure.

## Tests as a specification

Use the requirement, published contract, or confirmed example to decide what should happen. Turn words such as
“valid” into concrete cases before implementing a rule. Which records count toward the limit? Is the limit inclusive?
If two interpretations fit, show the smallest example where their outcomes differ and flag the open decision.

Suppose an import accepts **1 to 100 data records**, excludes the header from the count, and saves the whole batch
or nothing. Test each limit just below, at, and just above it. Each file below includes a header.

| Input | Expected outcome | Mistake this exposes |
| --- | --- | --- |
| 0 records | Reject the empty batch | Counting the header as data |
| 1 record | Save the one record | Excluding the lower limit |
| 2 records | Save both records | Skipping the first record |
| 99 records | Save all 99 records | Rejecting a batch below the limit |
| 100 records | Save all 100 records | Excluding the upper limit |
| 101 records | Reject the batch without saving any records | Silently dropping excess records |
| Valid record followed by an invalid one | Report the invalid record and leave existing data unchanged | Saving a valid prefix |

A characterization test can capture current behavior before a refactor. Label surprising results as observations.
Check them against the intended contract before treating them as requirements.

## Pick the level that exposes the failure

Prioritize past incidents, costly mistakes, and failures that users might discover too late. For a regression, keep
the shortest sequence that reproduces it, including an earlier attempt if the failure only happens on retry.

| Risk | Level | What needs to run |
| --- | --- | --- |
| The upper limit excludes 100 | Unit | The validation rule with counts just below, at, and above the limit |
| The header consumes one place | [Integration](integration.md) | The real parser and validator reading a file with 100 data records |
| The completion email links to the wrong batch | [End-to-end](e2e.md) | The user follows the emailed link and sees the records from this upload |

Choose the narrowest level that can reveal each defect. A unit test checks a rule in isolation. An integration
test checks what happens when parts work together. An end-to-end test follows a user through the system. The two
tests at 100 catch different errors. Repeating every validation case through the upload screen adds little evidence.

## Examples and properties

Pick inputs that separate plausible implementations. For an average, both summing and averaging `[-4, 4]` give
zero. The [assertion](assertions.md) that `[1, 2]` averages to `1.5` catches a missing division.

Property-based tests exercise a rule across generated inputs. For nonempty lists of small integers, the arithmetic
mean must lie between the smallest and largest elements. A function that always returns the minimum also satisfies
this property, so keep the exact examples. Define the input domain, save the seed and the smallest failing input,
and keep a focused regression case when it reveals a defect.
