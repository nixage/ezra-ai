---
name: ezra-create-test
description: Plan, write, or update tests for a specified behavior, a change to a public contract, or a reported regression.
---

# Plan and Write Tests

Identify the [requested testing outcome](../../../docs/foundation/general/skill-workflow.md#choose-a-skill) before running checks or editing.

Find the public entry point, its callers, and existing tests for the requested behavior. Check the project's local
documentation index for test conventions and commands. Use the [global index](../../../docs/readme.md) for
relevant technology guides. Where guidance is missing, inspect the runner configuration and nearby tests.

## Get an independent assessment

Handle a small, unambiguous edit directly when the scenario, test level and dependencies are already
settled, such as adding a known input to an existing case. Otherwise, when delegation is permitted,
start [ezra-test-engineer](../../../.codex/agents/ezra-test-engineer.toml) by agent type in a fresh context.
Give it the request, scope, contract, relevant guidance and access to the same code and tests. Ask for
a read-only assessment of missing scenarios, boundaries, test levels and dependencies that must stay real.
Keep test writing and execution with the primary agent.

If the client cannot select the role by name, give its linked instructions to a fresh agent when
permitted and disclose the substitution. If delegation is unavailable or fails, apply those criteria
yourself and report that limitation.

## Define the scenarios

1. Turn each requirement into a starting state, an action, and an observable outcome. For a regression, preserve
   the shortest sequence that triggers the failure. For a limit, include the boundary and its neighbors.
2. Derive expectations from the contract. For an unclear rule, [check the source](../../../docs/foundation/general/decision-making.md#trace-the-source). If two interpretations fit, show an input that separates them and flag
   the unresolved decision. Leave that expectation open while covering the agreed behavior.
3. Compare the [scenarios and test levels](../../../docs/foundation/testing/principles.md) with existing
   coverage. For each gap, identify the defect, the narrowest level that exposes it, and which dependencies must
   stay real. Cover the same input at two levels only when the tests expose different defects.

Develop your cases independently. Before writing tests or returning a plan, reconcile any agent report
with the contract and existing suites. Merge duplicates and discard cases already covered for the same risk.
If the user asks only for a plan, return the cases, levels, dependencies, and open decisions without editing files.

## Write the tests

For a tests-only request, leave product code unchanged even when a test exposes a defect.
Extend the closest relevant suite or create one following the project's conventions. Keep scenario inputs visible
in the test and use [fixtures](../../../docs/foundation/testing/fixtures.md) for incidental setup.
Choose [assertions](../../../docs/foundation/testing/assertions.md) that would fail for the identified defect.

- For a unit test, exercise the rule through its public interface. Consider generated cases when a stated
  property holds over a defined input domain.
- For an [integration test](../../../docs/foundation/testing/integration.md), run the parts that share
  responsibility for the outcome. Consider a failed write or concurrent requests when they can violate the rule.
  Choose [test doubles](../../../docs/foundation/testing/test-doubles.md) outside that boundary and check
  simulated responses against the [API contract](../../../docs/foundation/testing/contracts.md).
- For an [end-to-end test](../../../docs/foundation/testing/e2e.md), include the roles and handoffs needed
  to reach the final user-visible outcome.

## Verify and report

Run the affected tests and confirm the intended cases executed. Include dependent suites when shared setup changes.
For a regression, verify failure for the expected reason before the fix and success afterward when both versions
are available. If a test exposes a product defect, check the setup, keep the contract-based expectation, and change
product code only when the request includes a fix.

[Review every added or modified test against the applicable guides](../../../docs/foundation/testing/test-quality.md#review-test-changes)
before completing the task.

Report the scenarios and levels covered, commands and results, and any skipped or unverified behavior.
