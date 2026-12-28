---
title: Resource Dependencies
description: How shared Ezra resources link to one another after setup.
---

# Resource Dependencies

## Linking Principles

Use inline relative Markdown links for shared resources. Write them from the source file's location in Ezra's virtual layout, which puts `.agents/skills/`, `.codex/agents/`, and `docs/` under a common root. Setup rewrites local links and image destinations in `.md` files for the actual profile destinations. Unresolved destinations and local reference-style links or images cause setup to fail.

Link to a shared resource only when the same installation provides it. Keep a skill's own attachments beside its `SKILL.md` and link to them the same way.

## Verification

Verify adjacent skill assets, links between a guide and a skill, and agent references in the packaged installation. The [resource structure](resource-structure.md) explains source and installed paths.
