---
title: Integration Tests
description: How to choose real collaborators and verify interactions, partial failures, and concurrent updates.
---

# Integration Tests

An integration test exposes a mistake that can survive separate tests of the participating parts. A parser can
return a header and 100 records correctly, and a validator can accept a count of 100 correctly. The importer can
still pass 101 to the validator.

## What needs to run together

Name the interaction that could break. Keep the parts responsible for that interaction real. A
[test double](test-doubles.md) can supply a condition beyond that boundary.

| Failure to catch | Parts that need to interact | Evidence |
| --- | --- | --- |
| An importer counts the header | File parser, importer, and validator | A file with a header and 100 valid records produces 100 accepted records |
| A cart summary shows a stale count | Item picker, shared state, selection logic, and summary | Starting with one item, adding two in the picker changes the summary count from 1 to 3 |
| A second reservation overwrites the first | Reservation service and storage enforcing uniqueness | The duplicate is rejected and the original reservation still belongs to its owner |

For the cart, supply initial availability at the network boundary and interact with the picker. Setting the final
count directly in the summary skips the interaction. For the reservation, use an isolated store with the relevant
constraints enabled. A mock that rejects the second request can only demonstrate how the service handles rejection.

## Partial failures and rollback

An invalid record can trigger validation before any write. The [unchanged final state](assertions.md) proves that
no partial import persisted, but the test might never exercise rollback.

To exercise rollback, start with a known record. Let the importer write a new record, then make a later write
violate a unique constraint. Establish that the first write succeeded and the expected constraint caused the
failure. After the operation ends, read the committed state through a separate connection before test cleanup.
The original record should be unchanged and the new record absent.

Let the application manage its transaction. If the test wraps all writes in a transaction of its own, the separate
reader may see no changes even when the application would have committed the first write on its own.

## Concurrent updates

Suppose two buyers request the last seat. Create an event with one seat and no reservations. Commit that
[fixture](fixtures.md) so both buyers see it. Start the requests together using independent sessions. A single
connection or a transaction shared by the test can serialize the work.

Check for exactly one confirmation and one rejection due to lack of capacity, in either order. After both requests
finish, verify that the confirmed buyer owns the only reservation and no seats remain. A counter alone could hide
two confirmations that overwrote each other.

Starting requests together does not guarantee that the conflicting operations overlapped. For a known race,
reproduce the critical ordering with a controlled synchronization point where feasible. Check that the test can
expose the original defect before relying on it as a regression test.
