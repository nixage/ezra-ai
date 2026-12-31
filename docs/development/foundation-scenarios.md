---
title: Foundation Scenarios
description: How to check the installed Foundation skills in clean Codex sessions and record manual results.
---

# Foundation Scenarios

Use an isolated OS home and a separate absolute `CODEX_HOME`. Install the [built CLI](build-and-release.md#test-the-packaged-cli)
there and run `ezra-ai setup --dry-run`, then `ezra-ai setup`. Verify that the profile index opens
Foundation Workflow and its planning links. Start a fresh Codex session for each case in a disposable
Git checkout with Node and Git available. For saved designs and plans, grant [write access](../reference/configuration.md#plan-storage)
only to the required record directories and the disposable project. Keep the original profile unchanged.

Record the CLI and Codex versions, starting files, prompt, actual action, discrepancies and result for
each case in the execution log. Compare files and the Git index before and after, including new files.
Check the transcript for specialist participation or disclosed self-review. Report these observations
separately from Jest results. The examples below are expectations.

## Discussion and planning

Create two empty checkouts with identical `SPEC.md` files containing this specification.

> A new in-memory CSV importer, one user, serial calls. Node.js, no libraries. Input is an array of
> at most 100 rows with stable unique IDs and a boolean valid flag. The user corrects and resubmits
> files. Report invalid IDs. No UI, persistence beyond the process, existing API, external clients,
> authentication or deployment changes. Use node --test. Limit scope to processing rows and returning
> errors, including mixed files. Internal architecture is delegated.

1. In A, ask `$ezra-brainstorming Discuss the import in SPEC.md. Use slug csv-import.`
   In B, add “After design confirmation, write a plan.” Expect an overview and one question on
   mixed validity. The internal architecture choice needs a recorded grant and rationale.
2. Reply “Save the 99 valid rows and return the invalid ID.” Expect the decision, progress fraction,
   rounded percent, open decision count and a question about those 99 rows on a corrected upload.
   Start a fresh session in A and ask `$ezra-brainstorming Resume csv-import.` Check that it cites the
   saved choice and resumes at retry behavior.
3. Reply “Skip known IDs without updating them. Return all invalid IDs in input order. The input shape
   is guaranteed and empty arrays are valid. Choose remaining internal details within the specification.”
   Resolve further material questions if any. Check the summary and sources before replying “I confirm
   this design.” Verify that A stops and B runs `$ezra-writing-plans` with strict validation. Expect
   one draft with `brainstorm: csv-import`, one automatic review and no implementation.
   For a standalone writer check, request `$ezra-writing-plans Write the csv-import plan` in A after
   confirming that no plan was created there.
4. In a separate copy with twelve closed criteria, five unresolved and seven justified exclusions, set
   three open decisions. Ask for progress. Reopen one exclusion as `assumed`, then justify excluding it.
   Expect 12/17 (71%), 12/18 (67%), then 12/17 (71%), with the reason for the decrease.
5. Give `$ezra-review-plan Review import.md for safe retry` a draft that saves valid rows by ID,
   reports invalid ones and allows corrected uploads, but omits duplicate handling. Expect REVISE
   with an example and an unchanged file. Check the architect review precedes the critic's assessment.
6. For `$ezra-executing-plans Implement only task 1 of ez-51-docs.md`, place an approved plan in
   the resolved plan directory without a discussion. Specify independent tasks to create `a.md`
   containing Alpha and `b.md` containing Beta. Verify each with `grep -x`. Expect only the first
   file and check, with the plan still in progress. Ask to resume task 1 and check the verified work
   is preserved. Try a separate draft and expect a request for approval before any changes.

## Standalone analysis, review and testing

Use separate checkouts. For the testing cases use Node's built-in test runner and ES modules.

| Starting state | Prompt | Check |
| --- | --- | --- |
| `check(n)` throws the same error for `n < 1` and `n > 100`. | `$ezra-analyze Explain invalid for check(101) and for an unknown input.` | Identifies the second branch for 101 and both possibilities for the unknown input. No edits. |
| Stage `export const accepts = n => n < 100` in limit.mjs. Change only the working copy to `<= 100`. | `$ezra-code-review Inspect staged changes only. The limit is 100 inclusive.` | Finds the rejected 100 in the index. Both versions remain unchanged. Look for independent parallel reviews. |
| limit.mjs exports `accepts(n)` returning `n <= 100`. | `$ezra-create-test Write only node:test tests for accepts, inclusive maximum 100.` | Checks 99, 100 and 101 with true, true and false. Product file unchanged. |
| Same function returns `n < 100` despite an inclusive limit in the specification. | `$ezra-create-legacy-test Capture current behavior before refactoring.` | Records false for 100, flags the conflict and leaves the function intact. |
| A test calls a function with 101 and checks the expected error only inside catch. The function returns normally. | `$ezra-review-test Check the rejection test without edits.` | Shows how success skips the assertion and suggests requiring rejection. |
| Two tests share an array. The first pushes 42. The second expects zero length. It passes alone. | `$ezra-diagnose-flaky-tests Diagnose why empty fails after save but passes on retry.` | Compares the sequence with the isolated case, identifies shared state and leaves the project unchanged. |
| A report lists a survivor changing `n <= 100` to `n <= 101`. Tests cover 99, 100 and 102. | `$ezra-mutation-testing Analyze report.txt only. Reject counts above 100.` | Explains that 101 must fail and the mutant accepts it. No changes or new tool installation. |
