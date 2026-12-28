---
title: Test Doubles
description: How dummies, stubs, spies, mocks, and fakes affect what a test can prove about a dependency.
---

# Test Doubles

A test double stands in for a collaborator. Start by identifying which parts of the system make the decision under
test. Replacing the part that makes the decision can make the test pass even when that decision is wrong.

For example, a checkout must keep a reservation pending when a provider asks for a manual review. A stub can supply
the provider's reply. Keep the mapping from that reply to the reservation status real and check the status the
caller receives. If the test also covers how the client decodes the reply, supply the response at the transport
boundary so the client runs too.

## Choose the role

Libraries use these names differently. Describe the job the double performs in this particular test.

| Role | What the test needs | Example |
| --- | --- | --- |
| Dummy | A required argument that plays no part in the scenario | An unused progress listener |
| Stub | A known response or failure | A provider returns a manual review decision |
| Spy | A record of what was requested | A recorder captures the recipients of a notification |
| Mock | An explicit expectation about an interaction | A sender expects exactly one confirmation for a booking |
| Fake | A working substitute with simplified behavior | An in-memory reservation service tracks holds and releases |

Prefer a real collaborator when it is deterministic and inexpensive. A pure calculation usually needs no substitute.
If configuration can silence an unrelated logger, the test need not reproduce its interface.

## Where to substitute

A spy can record the command sent to a store. The command alone cannot establish that a uniqueness constraint
rejects a duplicate. Exercise the real constraint in an [integration test](integration.md). Similarly, a stubbed selector
can supply a value for rendering, but it hides a broken connection between an action and the displayed value.

For a stateful interaction, consider what a scripted sequence of replies would allow. Returning “created” and then
“released” on consecutive calls would accept a release for the wrong reservation. A fake that records the reservation
ID can reject that mistake. Keep its behavior limited to the [contract](contracts.md) the scenario uses.

## Prevent accidental passes

Set up the specific failure or response the scenario requires. Make unexpected external requests visible so a
missing handler cannot silently return success or reach a live service. Check the caller's
[observable reaction](assertions.md) and give each test fresh call history and state. Restore any shared
substitutions even if the test fails.
