---
title: Test Fixtures and Isolation
description: How to keep asserted values visible in each test and isolate mutable state, time, and shared resources.
---

# Test Fixtures and Isolation

A fixture supplies the starting state for a test. A reader should be able to see what makes this scenario different
without tracing a chain of setup helpers. Keep the values that determine the outcome next to the action.

## Keep asserted values visible

In the test body, explicitly set every mocked value that an assertion checks. This includes inputs used to
derive an asserted result. A reviewer reading just the test should see the concrete inputs and expected
outcome without opening a shared constant, factory, helper, or setup hook such as `beforeEach`.

Here the reader has to find `USER_MOCK` to know which fields and values the test checks.

```js
it('stores the loaded user', async () => {
  api.getUser.mockResolvedValue(USER_MOCK);
  await store.load();
  expect(store.data).toEqual(USER_MOCK);
});
```

Define the response inside the test. An [independent expectation](assertions.md#independent-expectations)
also catches a store that changes the response object in place.

```js
it('stores the loaded user', async () => {
  const data = { id: 1, name: 'Sam' };
  api.getUser.mockResolvedValue(data);
  await store.load();
  expect(store.data).toEqual({ id: 1, name: 'Sam' });
});
```

For a full object comparison, show every field. If the test checks only a display name built from first
and last names, specify both names in the test. A factory can supply unrelated fields. If the test only
checks that loading ends after a successful response, the entire user record can come from a fixture.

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
