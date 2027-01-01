---
title: Risk Assessment
description: Assess who could be affected, how severe the outcome would be and what is known about its likelihood.
---

# Risk Assessment

Describe the condition that exposes someone to harm, how the proposed or existing behavior causes it
and what the affected person would observe. Follow indirect effects and check whether a safeguard
already prevents the outcome. Drop a risk if the evidence rules it out.

## Judge each risk on its own evidence

- **Severity.** Describe what could be lost, who would be affected and how easily they could recover.
  Distinguish a repeatable inconvenience from an irreversible loss.
- **Likelihood.** Look for evidence that the triggering conditions occur in the relevant population.
  State that likelihood is unknown when the evidence only establishes a possible outcome.
- **Confidence.** Explain how directly the sources support the conclusion. You can be certain of the
  consequence under a given condition while having little evidence that the condition occurs.

Lead with the risks that matter to the decision. If a safeguard covers only some cases, identify
the remaining cases. Explain what evidence would change the assessment.

## Example with code

A proposed cleanup changes its target from a generated reports folder to its parent. The parent also
holds saved drafts. A recursive delete would remove any drafts there, breaking exports that read them.
Preferences stored elsewhere survive. Losing the only copy of a draft would be severe. The target path
establishes the mechanism, while the frequency of loss remains unknown without data on stored drafts.
An existing file listing can establish exposure for one installation.

## Example with requirements

A goal promises uninterrupted access during renewal. AC2 ends the old pass at midnight and AC3 starts
the new pass on approval. Approval after midnight would leave the holder without access unless a grace
period applies. The clauses support that conditional risk. They give no approval times, so the frequency
of the gap is unknown. Check the grace period rule and an example of a late approval.
