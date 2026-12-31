---
name: ezra-create-legacy-test
description: Write characterization tests for poorly covered code to capture its current behavior before a refactor or migration.
---

# Characterize Existing Behavior

Identify the [requested testing outcome](../../../docs/foundation/general/skill-workflow.md#choose-a-skill) before running checks or editing.

Use the version about to change as the baseline. A characterization test records an observation. Keep any new
requirements or proposed fixes separate from that record.

## Choose what to preserve

Find the change boundary, public callers, existing tests, and known incidents. Check the local documentation index
for project commands and conventions and the [global index](../../../docs/readme.md) for applicable guides.
Prioritize behavior the proposed change could disturb, especially past regressions and costly side effects.

Identify the [scenarios](../../../docs/foundation/testing/principles.md) and observations that distinguish
the old behavior from a plausible accidental change. If work is already in progress, identify the intended baseline
and use an isolated copy when needed. Preserve the developer's edits.

## Capture the baseline

1. Drive the existing public entry point with representative inputs. Include a boundary or failure path relevant
   to the change. Control time, generated values, and [shared state](../../../docs/foundation/testing/fixtures.md)
   so repeated runs are comparable.
2. Observe results, errors, and externally visible changes on the unchanged implementation. Keep the collaborating
   parts responsible for the behavior real. Use [doubles](../../../docs/foundation/testing/test-doubles.md)
   to isolate external effects.
3. Write focused [assertions](../../../docs/foundation/testing/assertions.md) for stable observations. Store
   the expected values independently. Recomputing them from the current implementation on each run would hide
   changes. For surprising outcomes, [distinguish observations from requirements](../../../docs/foundation/general/decision-making.md#trace-the-source).
   Report any conflict with a documented rule.
4. Run the new tests against the baseline. Investigate differences between runs before relying on the results.
   If the original behavior cannot be observed, report the gap and identify any unverified cases.

## Verify the change when requested

For a characterization-only request, leave production code unchanged. If a refactor is also requested, establish
a passing baseline first, then rerun the same tests after each relevant change. Investigate a difference before
updating any expectation. For an intentional behavior change, identify the new requirement and cover it explicitly.

[Review every added or modified test against the applicable guides](../../../docs/foundation/testing/test-quality.md#review-test-changes)
before completing the task.

Report the baseline, behaviors captured, unexpected observations, and test results. State which comparisons remain
unverified.
