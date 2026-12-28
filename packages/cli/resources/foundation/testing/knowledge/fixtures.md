---
title: Test Fixtures and Isolation
description: How to build small, independent test data sets and isolate mutable state, time, and shared resources.
---

# Test Fixtures and Isolation

A fixture supplies the starting state for a test. A reader should be able to see what makes this scenario different
without tracing a chain of setup helpers. Keep the values that determine the outcome next to the action.

## Local examples and reusable factories

A literal is often the clearest choice for a small input. Introduce a factory when several tests repeat incidental
setup or a valid object has related fields that must agree. Give it a small set of predictable defaults.

Suppose a test checks the limit on the number of records in a file. In this example the factory generates valid,
distinct rows. The test chooses the size of the batch and whether it contains a header.

```text
file = makeImportFile(header = true, recordCount = 100)
result = importFile(file)
expect result.acceptedCount to equal 100
```

A helper called `makeLargeFile()` would hide the boundary. Deriving the count from the production limit would let
the test follow an accidental change to that limit. Keep a fixed example when the number itself is a requirement.

## Independent data

- Create fresh mutable objects for each test, including nested collections. Copying an order while sharing its
  list of items still lets one test change another's input.
- Build states the system can reach. For a paid order, keep the payment and order identifiers consistent. In a
  negative case, break the specific constraint the test is meant to exercise and keep unrelated fields valid.
- Base external examples on the [provider contract](contracts.md). Use synthetic values in place of personal data,
  credentials, and volatile identifiers. Preserve distinctions such as an omitted field and an explicit `null`.

## State outside the fixture

| Source of interference | How to isolate it |
| --- | --- |
| Current time, locale, or randomness | Control the inputs that affect the outcome. Record the seed for generated cases. |
| Process-wide settings or listeners | Isolate conflicting cases in separate processes or run them serially. Restore shared state even after a failure. |
| Files, database rows, or cache entries | Give each test its own directory or namespace and remove only what it owns. |
| Background tasks | Wait for work owned by the test to finish or cancel it before releasing its resources. |

A worker-specific database prevents conflicts between workers. Tests on the same worker can still inherit rows.
Start each case from a known state and verify isolation by varying the [execution order](test-quality.md).
