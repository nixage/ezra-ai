---
name: ezra-diagnose-flaky-tests
description: Diagnose tests that fail intermittently, pass on retry, or depend on execution order, parallelism, or the CI environment.
---

# Diagnose Intermittent Test Failures

Identify the [requested testing outcome](../../../docs/foundation/general/skill-workflow.md#choose-a-skill) before running checks or editing.

Read the [failure comparison guide](../../../docs/foundation/testing/test-quality.md#intermittent-failures)
before retrying. Capture the first failure and its run conditions. Check the local documentation index and
runner configuration for reproduction commands. Use the [global index](../../../docs/readme.md) for runner
or browser guidance. For a read-only request, isolate checks that write artifacts or use supplied evidence.

## Isolate the cause

Reproduce the original conditions. Choose a comparison from the guide and change one factor at a time.
For order dependence, isolate [shared state](../../../docs/foundation/testing/fixtures.md#state-outside-the-fixture).
For parallel failures, check [concurrent updates](../../../docs/foundation/testing/integration.md#concurrent-updates).
For missed events, trace the [assertion](../../../docs/foundation/testing/assertions.md#assertions-that-can-be-skipped).
Keep the assertion unchanged. Stop once the evidence identifies a cause or the next comparison needs unavailable data.

## Verify and report

For diagnosis alone, report the evidence without editing the project. When a fix is requested, address the
demonstrated cause and preserve the original behavioral check. Extra retries, longer waits, and skipped assertions
can hide the failure. Rerun the original reproduction and vary the implicated condition to check the fix.

If the fix changes tests, [review those tests against the applicable guides](../../../docs/foundation/testing/test-quality.md#review-test-changes).

Report the reproduction command, results by condition, suspected or confirmed cause, and remaining uncertainty.
Distinguish failures in the product, the test, and the environment.
