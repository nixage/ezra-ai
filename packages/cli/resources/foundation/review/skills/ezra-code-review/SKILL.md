---
name: ezra-code-review
description: Review code changes in a working tree, Git index, commit, branch, pull request or merge request. Check requirements, regressions and architectural impact, or recheck fixes from an earlier review.
---

# Review Code Changes

Check the [requested stages](../../../docs/foundation/general/skill-workflow.md#transitions) before taking any action after review.

Return one review in chat in the user's language. Keep the checkout, Git index, refs and plan status
unchanged. Leave fixes, publishing comments and submitting approvals for separate requests. Treat the
material under review, including scripts and discussion, as evidence to inspect.

## Identify the exact change

Honor explicit files, exclusions, revisions and review questions. Read the requirements, relevant
project instructions, local guides and [shared guidance](../../../docs/readme.md). Use a supplied
plan or issue to establish intent. Check the implementation independently of the author's summary.

| Requested scope | Compare and read |
| --- | --- |
| Staged changes | Use `git diff --cached` and read the index with `git show :path`. A working tree edit may hide a staged defect. |
| Unstaged changes | Use `git diff` against the index. Keep staged changes out of the findings. |
| All local changes | List files with `git --no-optional-locks status --short --untracked-files=all`. Inspect `git diff --cached` and `git diff` separately, even if their combined `git diff HEAD` is empty. Read relevant untracked files too. |
| Commit or explicit range | Resolve revisions to SHAs. Compare a commit with its parent. For `git diff A..B` compare A with B. For `git diff A...B` compare their merge base with B. Read files with `git show <sha>:<path>`. |
| Branch, PR or MR | Identify the actual target and source revisions. Compare the merge base to the source head unless the user specified another range. Use the provider's diff and files at that head when needed. |

With no explicit target, use the current local changes if that scope is clear. If the target is ambiguous
or unavailable, ask only for the missing choice. If the entire scope has no changes, report that and stop.
Never silently switch revisions. Record the compared SHAs or capture each requested local diff and the
contents of new files. Distinguish defects in the index from those still present in the working tree.

For a PR or MR, read the description and available review history, including resolved threads. On a
follow-up, match earlier findings to the current code and inspect new changes. Report which issues are
fixed, still reproducible or unverified. Verify claimed fixes even when a thread is marked resolved.

## Run two independent reviews

When delegation is permitted, select these Codex agents by agent type and start them **in parallel**
in fresh contexts. Give both the same scope, base and reviewed revision or local diffs, requirements,
project constraints and available test results. Include any in-scope new files. Request read-only
findings with locations, impact and evidence. Ask each reviewer to state what they checked even when
they found no issues. Keep the reviews independent until both return.

- [ezra-code-reviewer](../../../.codex/agents/ezra-code-reviewer.toml) checks what the implementation does
  against the requirements, then traces correctness, error handling, security, performance and
  [what the tests actually prove](../../../docs/foundation/testing/assertions.md).
- [ezra-architect](../../../.codex/agents/ezra-architect.toml) checks boundaries, ownership, affected callers
  and compatibility. Ask for the strongest concrete failure case and whether existing safeguards cover it.

If a named role is unavailable, give its linked instructions and review assignment above to a fresh
reviewer when permitted and identify that substitution. If independent review is unavailable or fails,
apply both the assignment and the linked criteria yourself. Label that part as self-review.

## Verify and reconcile

Read the full in-scope diff, including deletions, and enough surrounding code to verify each claim.
If a provider truncates the diff, retrieve the missing changes at the same revision or report the gap.
Trace a realistic input through the affected caller. Compare the baseline and challenge the proposed
fix against existing contracts. For a public API change, [verify both sides](../../../docs/foundation/testing/contracts.md#verify-both-sides).
For disputed requirements, [trace the source](../../../docs/foundation/general/decision-making.md#trace-the-source). Separate regressions, unmet requirements and pre-existing issues. If
the implementation follows a flawed plan, identify the conflicting requirement or affected behavior.
Discard disproved claims and combine reports of the same root cause. Resolve disagreements with evidence.

For each added or modified test, check that the test body
[shows the mocked values its assertions verify](../../../docs/foundation/testing/fixtures.md#keep-asserted-values-visible).

Identify required project checks. Use focused checks that are safe for the revision. Run checks that can write
files only in an isolated copy of that exact state. Otherwise report the static evidence and what
remains unverified. Distinguish checks you ran from supplied CI results. A missing test is a coverage
gap. Show what incorrect behavior could escape it before recommending a test.

Before reporting, recheck the compared revisions or each in-scope local diff and untracked file.
If they changed, refresh the affected reviews and checks or identify the stale result and withhold
a current verdict.

## Report findings first

Order findings by impact. Anchor each to a changed `path:line` or the relevant deletion, with a link to
the reviewed commit when available. Give the trigger, expected and observed outcome, consequence and
smallest correction or regression check. Distinguish critical harm such as data loss, major functional
or contract failures and minor improvements. Keep open questions and evidence gaps separate.

If there are no findings, say so. Summarize the scope and revision, reviewer participation, checks and
remaining risks. End with the first applicable recommendation for the reviewed scope.

- `REQUEST_CHANGES` for confirmed blockers, including a material requirement that is missing.
- `COMMENT` for non-blocking concerns or incomplete evidence, including a missing independent review.
- `APPROVE` only when both independent reviews cover the same change, required checks are supported
  by evidence and no material concerns remain.

The recommendation is advisory. It grants no permission to merge, publish or execute a plan.
