---
title: Decisions and Delegation
description: Read when attributing a requirement, resolving conflicting evidence or acting on a delegated choice.
---

# Decisions and Delegation

## Trace the source

| Kind | What to record | Import example |
| --- | --- | --- |
| Fact | A verified observation and its input, revision or location | The current importer stores the first valid row before failing on row two. |
| Requirement | The applicable specification, explicit user request or binding project rule | The specification requires an error for each invalid row. |
| Proposal | A possible change, its cost and the reason to recommend it | Reuse a stable row ID to detect retries. |
| Assumption | An unverified interpretation and what would settle it | The file might contain stable IDs. Check the input contract. |
| Decision | The selected outcome, rationale and developer answer, authoritative requirement or delegation that settles it | The developer chose to skip previously saved IDs on retry. |

Cite the source of **each material decision**, including decisions grouped under one criterion. Tests
show expectations for covered inputs. Code shows current behavior. Neither alone settles a redesign.
When sources conflict, show the concrete difference and ask which rule governs the affected case.
Reuse unambiguous requirements. For a behavior-preserving refactor, keep verified behavior without
asking about every branch. For a redesign, clarify which existing outcomes must survive.

## Delegation

Ask about consequential choices in behavior, scope, compatibility, contracts, business rules,
architecture, ownership, abstractions and dependencies unless a requirement or delegation settles them.
Choose routine reversible details such as private names, file organization and formatting directly.
Escalate even a private algorithm choice if it changes observable ordering or material performance.

“Decide yourself” covers the current question. A named area covers related choices inside it until
the developer narrows or expands it. Record the grant, its limits, your choice and why it fits.
The developer retains final design confirmation and plan approval.

For example, with architecture delegated, assign retry checks to an internal service and explain why.
Requiring a new client field would change the public API. Pause that choice. External dependencies,
business rules and scope changes also require explicit authority in each area. If the developer
already authorized a specific API change, apply it within that limit without asking again.
