---
title: End-to-End Tests
description: How to select high-risk user journeys, coordinate multiple actors, and verify the final outcome.
---

# End-to-End Tests

An end-to-end test exercises a complete task through the interface its users rely on. For a web application that
can be a browser. For a service used directly by other systems it can be the public API. Describe who acts, what
they do, and how they can tell the task succeeded.

## Which journeys justify the cost?

Start with past incidents and the consequences of a failure. Give priority to irreversible actions, changes to
money or access, and handoffs to another system. Identify what could still break if the
[unit and integration tests](principles.md) passed.

| Candidate | Where the risk is best observed |
| --- | --- |
| A batch exceeds its size limit | A unit test can check the exact threshold |
| A valid upload fails because the parser counts the header | An integration test can exercise the parser and validator together |
| A guest cannot open an invitation without already having an account | An end-to-end test can follow the delivered link in a fresh session through the real routing and sign-in flow |

A single user journey can cover a high-risk handoff. Leave the full set of input combinations at the narrower
level. Include a failure path when it is itself the risk, such as reuse of a single-use invitation.

## Follow the user to the outcome

Suppose an organizer invites a guest to a private workspace. The link should grant access once.

- **Organizer.** Create an isolated workspace and send an invitation to a unique test address. If the organizer's
  screen is outside the scenario, issue the invitation through the application's supported API.
- **Mail service.** Capture the outgoing message in a test mailbox. Use the link from that message. Constructing a
  URL from a database token would miss a broken link in the email.
- **Guest.** Open the link in a fresh session, complete the required registration, and verify access to the
  intended workspace. An “invitation sent” message only describes the organizer's step.
- **Reuse.** If the contract requires rejection on reuse, open the same link in another fresh session and verify
  that the application reports it as used. An unrelated sign-in error would leave the single-use rule untested.

The mailbox lets the test exercise message generation and the link. Delivery through a real mail provider remains
outside this test.

## Reliable observations

Use [independent data](fixtures.md) and locate controls by their user-facing purpose, such as a role and accessible
name. Wait for a specific message or visible state with a bounded timeout. A fixed pause can end before the result
arrives. If the test only passes on retry, preserve the first failure for [diagnosis](test-quality.md).
