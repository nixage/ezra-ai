---
name: ezra-mutation-testing
description: Run a configured mutation test suite or analyze an existing report to identify untested behavior and explain surviving mutations.
---

# Assess Tests with Mutation Testing

Identify the requested files, behavior, and test suites. For a report review, check the revision, scope, and
baseline recorded in the report. Keep the review read-only and flag missing evidence or differences from the
current code.

## Run a focused comparison

When a run is requested, find the project's mutation tool and commands in the local documentation index and
configuration. Check the [global index](../../../docs/readme.md) for relevant tooling guidance. If the
project has no configured runner, report what is missing and use any available results. Tool installation and
configuration changes require their own scope.

Run the selected tests on the unchanged implementation first. If they fail, report the baseline failure and
resolve it only if requested. Once the baseline passes, run the configured tool on the relevant code. Use an
isolated copy if the runner rewrites source files.

## Interpret the report

Read the [mutation results](../../../docs/foundation/testing/test-quality.md) against the public contract.
For each surviving change in scope, locate the original and altered expressions and trace their effects to the
caller. Look for a distinguishing input, including one the contract requires the system to reject.

| Evidence | Conclusion and response |
| --- | --- |
| A specified result changes | Identify the missing [scenario](../../../docs/foundation/testing/principles.md) or weak [assertion](../../../docs/foundation/testing/assertions.md). |
| The difference depends on an unspecified rule | Show the competing outcomes and flag the decision for clarification. |
| All allowed inputs produce the same observable effects | Explain why the change is equivalent within that domain. |
| Evidence is insufficient | Keep the mutation unresolved and name the missing constraint or observation. |

Separate uncovered code, timeouts, invalid mutations, and runner errors from survivors. Use the report's scoring
rules if available. A failed search for a distinguishing input alone cannot establish equivalence.

## Verify and report

If improving tests is in scope, add a case that expresses the requirement. Run it against the original code and
repeat the focused mutation run to confirm the targeted change is detected. Preserve production behavior, thresholds,
and exclusions. Avoid assertions on private details solely to change the score.

If tests changed, [review them against the applicable guides](../../../docs/foundation/testing/test-quality.md#review-test-changes).

Report the baseline, scope, commands or report source, and results by category. Give each remaining survivor's
location, evidence, and next action. Identify any changes that could not be rechecked.
