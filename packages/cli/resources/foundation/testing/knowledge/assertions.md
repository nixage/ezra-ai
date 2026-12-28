---
title: Assertions and Observable Behavior
description: How to detect misleading test results, verify failures and side effects, and keep expected values independent.
---

# Assertions and Observable Behavior

Read the test name next to its assertions. A test called “rejects an invalid batch” that checks only for a request
ID also passes when the system accepts the batch. Name a plausible defect and explain which assertion would fail.

## What each assertion proves

In the [atomic import example](principles.md), the store already contains record `A`. The file contains a valid
record `B` followed by an invalid record `C`.

| Observation | What it establishes | What could still be wrong |
| --- | --- | --- |
| The import fails | The operation did not complete successfully | The file might never have opened |
| The error identifies the validation failure on `C` | The importer rejected the intended record for the expected reason | It might already have saved `B` |
| The store contains one record | The count stayed the same | `B` might have replaced `A` |
| A fresh read returns only the original `A`, unchanged | No partial change persisted | The importer might have rejected the file for an unrelated reason |

Together, the specific failure and the final state establish the promised outcome. Keep an independent copy of the
original values. Comparing two references to the same mutable record can hide an in-place change. Proving that a
write actually rolled back requires a [failure after a write](integration.md).

## Independent expectations

Derive expected values from the requirement or a worked example. Suppose a fee is 10% of the order total, rounded
to whole units with ties rounded up. For an order of 105 units the fee is 10.5 before rounding, so expect 11.
Calling the same pricing function as the checkout to compute the expectation would hide a defect that rounds to 10.

Compare the fields, ordering, and wording that matter to the caller. If order is unspecified, asserting an exact
sequence can reject a correct result. If each item must appear exactly once, converting both sides to sets can
hide a duplicate. Compare the count of each item instead.

## Assertions that can be skipped

- An assertion inside a catch block never runs if the action succeeds. Require the expected failure and check its
  cause. Keep setup outside the action expected to fail.
- A loop over an empty result can pass without checking anything. Assert the expected items or count as well as
  the condition on each item.
- An asynchronous assertion can finish after the test. Wait for the action and the assertion to complete. A claim
  that no event occurred needs a defined endpoint, such as completion of the queue drain for that batch.

## Calls as evidence

Suppose a successful import must send one notification for two records. Checking that `notify(2)` occurred still
lets the sequence `notify(2)`, `notify(0)` pass. Check the payload and the number of notifications for that import.
A [test double](test-doubles.md) at the sender can establish what the importer requested. Delivery requires a
separate observation at the receiving end. Leave private helper calls free to change during refactoring.

When a double supplies a response, check what the caller does with it. A stub configured to reject a request will
return that rejection even if the caller incorrectly marks the operation as successful.
