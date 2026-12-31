---
name: ezra-diagnose-flaky-tests
description: Diagnose tests that fail intermittently, pass on retry, or depend on execution order, parallelism, or the CI environment.
---

# Diagnose Intermittent Test Failures

Preserve the first failure before retrying. Record the revision, failing test, command, expected and actual result,
and the last completed step. Capture the seed, order, worker count, and environment differences when available.
Compare runs of the same revision and inputs. A passing retry alone leaves the cause open.

Check the local documentation index and runner configuration for reproduction commands. Use the
[global index](../../../docs/readme.md) for relevant runner or browser guidance.

## Isolate the cause

Reproduce the original conditions where possible. Change one factor at a time and keep the assertion unchanged.
Use the [guidance on intermittent failures](../../../docs/foundation/testing/test-quality.md) to interpret
the results.

| Failure pattern | Comparison | Evidence to look for |
| --- | --- | --- |
| Passes alone | Run the failing case with and without the smallest preceding sequence that triggers it | A changed [fixture or shared resource](../../../docs/foundation/testing/fixtures.md) |
| Fails in parallel | Compare the original worker count with a serial run, then isolate the contested resource | A shared key, file, or port, or a [product race](../../../docs/foundation/testing/integration.md) |
| Fails on particular machines or dates | Reuse the seed and vary the clock, time zone, locale, or environment separately | An input that differs between runs |
| Sometimes misses an event | Compare the action, event, and [assertion](../../../docs/foundation/testing/assertions.md) in the trace | A late subscription, a stale observation, or an action that never completed |

Limit retries to comparisons that could distinguish possible causes. Stop when the evidence identifies a cause
or further checks need unavailable data. If the cause remains uncertain, separate hypotheses from observed facts
and explain which observation would settle the question.

## Verify and report

For diagnosis alone, report the evidence without editing the project. When a fix is requested, address the
demonstrated cause and preserve the original behavioral check. Extra retries, longer waits, and skipped assertions
can hide the failure. Rerun the original reproduction and vary the implicated condition to check the fix.

If the fix changes tests, [review those tests against the applicable guides](../../../docs/foundation/testing/test-quality.md#review-test-changes).

Report the reproduction command, results by condition, suspected or confirmed cause, and remaining uncertainty.
Distinguish failures in the product, the test, and the environment.
