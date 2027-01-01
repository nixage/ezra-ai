---
title: Analysis Methodology
description: Use a concrete case to explain an outcome, distinguish possible causes or assess a proposed change.
---

# Analysis Methodology

Start with the question the reader needs answered. Identify the subject, the relevant version and
the limits of the available evidence. Work through one case that could change the answer.

## Match the evidence to the question

| Question | What to trace | What could change the conclusion |
| --- | --- | --- |
| What happens? | Follow an input through the deciding conditions to the observable result. | A nearby input takes a different branch. |
| Why did it happen? | Compare the expected and observed results. Locate the first difference from a working case. | Another cause produces the same symptom. |
| What would change? | Compare the current rule with the proposal. Follow the effects through everyone who relies on the rule. | An exception protects one group or leaves another exposed. |

[Identify the source](../general/decision-making.md#trace-the-source) of each material claim. Give the
reader a precise reference such as a clause, a line or an observation with its input. Separate what the
source establishes from what you infer. When sources disagree, show the case on which they disagree.
Leave the choice of the governing rule to the decision maker.

## Test competing explanations

Ask what observation would rule out each plausible explanation. Compare the evidence for and against
each one, including a successful case when available. Explain ties when the evidence supports several
causes equally. Stop when the question is answered or the next observation is unavailable. In the
latter case, name the gap and the smallest check that would resolve it.

### Example with code

A check accepts 1 through 100 and reports the same error for `n < 1` and `n > 100`. The successful
case 100 and the failing case 101 isolate the upper boundary. An error report without the input leaves
both branches possible. The original value from the failing request would distinguish them.

### Example with requirements

A goal promises to preserve personal data. AC1 calls for removing all application files. Both can hold
if personal data is stored separately. A personal note inside an application folder exposes the ambiguity.
Ask which records count as personal and look for an acceptance check covering that note.
