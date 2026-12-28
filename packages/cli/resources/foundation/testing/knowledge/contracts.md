---
title: API Contracts and Test Data
description: How to reconcile provider and consumer expectations, verify test doubles, and detect changes in an API.
---

# API Contracts and Test Data

A client and its [test double](test-doubles.md) can agree with each other and both be wrong about the provider.
A reservation client, for example, might treat every successful response as a confirmed booking even though the
provider can also return a decision pending manual review.

## State what each side promises

Describe the request the provider accepts and the outcomes the consumer must handle. Include required fields,
units, permitted values, and the difference between a business rejection and a transport failure. Check the
published schema, documented behavior, and representative responses for the same API version.

Suppose the provider issues a booking reference only when it confirms a reservation.

| Outcome | Example response | Expected client behavior |
| --- | --- | --- |
| Confirmed | `{"decision":"confirmed","reference":"R1"}` | Show the booking reference |
| Under review | `{"decision":"pending","reference":null}` | Show that the decision is pending |
| Rejected | `{"decision":"rejected","reason":"full"}` | Explain that the session is full |
| Connection lost before a reply | No response | Keep the outcome unknown until the client can reconcile it |

Here the pending response includes a field whose value is `null`. The rejection omits that field. A
[fixture factory](fixtures.md) that inserts a default reference in both cases would conceal the distinction.

An example establishes one possible response. Seeing a field in every sample does not establish that it is required.
If the schema requires a string but the provider sends `null`, record the field, the conflicting evidence, and which
consumer behavior depends on the answer. Resolve the discrepancy with the contract owner before choosing a default.

## Verify both sides

- **Consumer.** Exercise the real client against controlled responses. Check the outgoing request, including the
  fields that affect its meaning, and the resulting behavior for each decision. Cover a timeout separately from
  a rejection. A lost response can follow a successful booking.
- **Provider.** Check that the provider accepts the agreed request and returns the promised response for each
  scenario. When both sides are under development, share the examples and expected meanings so each side can run
  its own checks independently.
- **External provider.** Compare the examples with an approved sandbox or published contract separately from
  routine isolated tests. A provider outage leaves compatibility unverified. A changed field type is evidence of
  a mismatch that needs investigation.

Keep fixtures and client expectations tied to the same contract version. When it changes, check the effect on
existing consumers before regenerating examples. A response can still match the schema while its meaning changes,
such as a duration switching from minutes to seconds.
