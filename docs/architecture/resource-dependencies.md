---
title: Resource Dependencies
description: How shared Ezra resources link to one another after setup.
---

# Resource Dependencies

## Linking Principles

Source links between shared resources use Ezra's virtual layout. This layout has `.agents/skills/`, `.codex/agents/`, and `docs/` under a common root. Setup rewrites links between those resources for the actual profile destinations.

Link to a shared resource only when the same installation provides it. Keep a skill's own attachments beside its `SKILL.md` and use relative links.

## Verification

Verify adjacent skill assets, links between a guide and a skill, and agent references in the packaged installation. The [resource structure](resource-structure.md) explains source and installed paths.
