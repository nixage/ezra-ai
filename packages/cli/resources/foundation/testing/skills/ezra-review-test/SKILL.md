---
name: ezra-review-test
description: Review existing tests without editing files. Identify missed behaviors, misleading assertions, and unreliable tests.
---

# Review Tests

Identify the [requested testing outcome](../../../docs/foundation/general/skill-workflow.md#choose-a-skill) before running checks or editing.

Return findings in the response. Leave the working tree and Git index unchanged. If a command could write caches,
reports, or snapshots, run it in an isolated copy that includes the changes under review or use static analysis.

Identify the requested scope, public contract, callers, and related tests. Check project conventions through the
local documentation index and relevant technology guidance in the [global index](../../../docs/readme.md).
Use the project configuration and neighboring suites where guidance is missing.

## Request an independent review

When delegation is permitted, start [ezra-test-engineer](../../../.codex/agents/ezra-test-engineer.toml)
by agent type in a fresh context. Provide the same scope, code and test versions, requirements and
project guidance. Ask for read-only findings with locations and counterexamples covering missed
behavior, misleading assertions, test doubles and reliability. Perform the checks below independently.

If the client cannot select the role by name, give its linked instructions to a fresh reviewer when
permitted and disclose the substitution. If delegation is unavailable or fails, apply those criteria
yourself and label the result as self-review.

## Check what the tests prove

- Read the name alongside the [assertions](../../../docs/foundation/testing/assertions.md). Trace the setup
  and action to confirm the intended condition is reached and the assertion must run. Look for swallowed failures,
  unfinished asynchronous work, and expected values computed by the code under test.
- Check that [mocked values verified by each assertion](../../../docs/foundation/testing/fixtures.md#keep-asserted-values-visible)
  are explicit in the test body. For a visibility issue, identify the assertion and the values hidden by setup.
- Identify which collaborators make the decision. Check whether a
  [test double](../../../docs/foundation/testing/test-doubles.md) supplies the very result the test claims
  to verify. For an [integration test](../../../docs/foundation/testing/integration.md), trace what actually
  runs across the boundary. Compare simulated responses with the
  [API contract](../../../docs/foundation/testing/contracts.md).
- Check whether [shared state](../../../docs/foundation/testing/fixtures.md), timing, or private implementation
  details could make correct behavior fail. Explain the triggering condition. A single failure alone cannot
  establish that a test is intermittent. When retry results differ, check the
  [run conditions](../../../docs/foundation/testing/test-quality.md#intermittent-failures) before attributing a cause.

## Look for missing behavior

Compare the [required scenarios](../../../docs/foundation/testing/principles.md) with the suite across levels.
Start with past defects, boundaries, and failure paths. For [end-to-end journeys](../../../docs/foundation/testing/e2e.md),
check that the test reaches the user's outcome. Look for existing coverage before reporting a gap.

For each behavioral concern, give a concrete faulty outcome that would pass or a correct outcome that would
fail. Drop any finding that the existing checks disprove. If a limit, default, or rounding rule has no confirmed
requirement, describe the ambiguity separately. A missing test alone does not establish a product defect.

## Report

Verify the independent findings against the reviewed version before combining them with your own.
Merge duplicates, resolve disagreements with evidence and give one report. Identify which checks were
independent and any that could not be completed.

Lead with the highest-impact findings. Give the file and line, scenario, consequence, and smallest useful test
change. Include the counterexample for behavioral concerns. For a missing case, point to the relevant behavior
or nearest test. Separate test weaknesses from confirmed product defects. State explicitly when there are no
findings. Summarize coverage, checks performed, and anything that could not be verified.
