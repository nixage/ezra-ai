---
title: Test Quality and Reliability
description: How to review test changes and interpret coverage, mutation results, intermittent failures, and production incidents.
---

# Test Quality and Reliability

A suite can exercise every line of a validator while accepting the wrong boundary. To judge the tests, identify
a defect they should detect and the evidence that they detect it.

## Review test changes

Before completing work that adds or modifies tests, review every added or modified test in the final diff. Use the
applicable project and Ezra testing guides directly as the checklist. For each assertion, check that the test body
[shows the mocked values it verifies](fixtures.md#keep-asserted-values-visible), including inputs to derived
results. Fix deviations within scope and repeat the review for any tests revised afterward.

Report which tests were reviewed and any unresolved deviations separately from the test-run results. Running the
tests verifies behavior. Reviewing the changes verifies how the tests follow the guides.

## Coverage and mutation testing

Coverage identifies code or branches that ran. Mutation testing makes small changes to the implementation and
checks whether the tests detect them. First establish that the same tests pass on the original implementation.
A test that fails for the intended reason provides evidence that the [assertion](assertions.md) distinguishes
the two behaviors.

Suppose a batch can contain up to 100 records. Tests with 50 and 101 records exercise both outcomes of
`count <= 100`. Changing the condition to `count < 100` leaves both tests green. A valid batch of exactly 100
exposes the change.

| Result | Interpretation | Useful response |
| --- | --- | --- |
| The changed code never ran | The selected tests did not reach it | Check the test selection and missing scenarios |
| A change survives on a specified boundary | The suite may miss a real defect | Add the smallest input that separates the required and changed outcomes |
| A change affects an undocumented default | The intended behavior is unclear | Resolve the requirement before writing an expectation |
| Both versions agree on every specified outcome, including required rejections | The mutation is equivalent within that domain | Explain why no observable result can differ |
| The run fails during setup | The run gives no evidence about the behavior | Fix the setup and repeat the comparison |

For integer counts, `count <= 100` and `count < 101` are equivalent. The same argument would fail for fractional
inputs. A few matching examples alone cannot establish equivalence.

Check the required rejections too. Changing `count <= 100` to `count <= 101` preserves every valid
batch but accepts a batch that must fail. A failed search for a distinguishing input leaves a mutation
unresolved. Claim equivalence only when the observable results and side effects agree across the contract.

A mutation score reports the share of counted mutations that the suite detected. Compare scores over the same
code and mutation types. Check how the report counts uncovered code, timeouts, invalid changes, and exclusions.
Excluding a surviving mutation can raise the score without improving a single test.

## Intermittent failures

Preserve the first failure, revision, failing test, command, expected and actual result, last completed step,
inputs, seed, order, worker count and environment where available. A passing retry leaves the cause open.
Use comparisons that can distinguish a product failure from test interference or environmental changes.

| Failure pattern | Comparison | Evidence to look for |
| --- | --- | --- |
| Passes alone | Run the failing case with and without the smallest preceding sequence that triggers it | A changed [fixture or shared resource](fixtures.md) |
| Fails in parallel | Compare the original worker count with a serial run, then isolate the contested resource | A shared key, file, or port, or a [product race](integration.md) |
| Fails on particular machines or dates | Reuse the seed and vary the clock, time zone, locale, or environment separately | An input that differs between runs |
| Sometimes misses an event | Compare the action, event, and [assertion](assertions.md) in the trace | A late subscription, a stale observation, or an action that never completed |

For timing issues, wait for the promised event and preserve checks on required intermediate behavior.
A changed assertion can hide the original failure. Recheck the original conditions and vary the suspected cause.
Record any unresolved failure and the risk left uncovered by a temporary exclusion.

## Interpret trends in context

Compare like scopes and report the denominator. If 3 of 12 failed runs were traced to unstable tests, those tests
accounted for 25% of failures. That figure says nothing about the fraction of all runs that failed.

Read coverage and mutation scores alongside reliability and production incidents. When a defect reaches production,
check whether the scenario was missing, the assertion was too weak, the environment differed, or the relevant test
never ran. Review any snapshot updates against the intended behavior. Accepting a new snapshot can accidentally
turn a regression into the expected result.
