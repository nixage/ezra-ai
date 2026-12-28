---
title: Resource Structure
description: Source files and installed locations for Ezra guides, skills, agents, and templates.
---

# Resource Structure

Shared resources live in `packages/cli/resources/`. The source tree groups them by module and topic. Files under each topic use a directory that describes how setup installs them.

## Installed Paths

| Source below `<module>/<topic>/` | Installed destination |
| --- | --- |
| `knowledge/<path>.md` | `<Codex home>/ezra/docs/<module>/<topic>/<path>.md` |
| `skills/<name>/` | `~/.agents/skills/<name>/` |
| `agents/<name>.toml` | `<Codex home>/agents/<name>.toml` |

## Guides

Use Markdown with a `title` and a `description` in YAML frontmatter. Setup groups the installed guides by module and topic in the global index.

## Skills

Each installed skill directory contains `SKILL.md` and may include assets or scripts that the skill uses. The `name` field and the directory name use the same `ezra-` prefix. Preserve the directory structure for links to adjacent assets.

## Agents

Agent files use `ezra-<role>.toml`. Match the TOML `name` to the filename stem so the role name can be referenced in skill instructions.

## Templates

Ezra ships templates and other supporting files with the resources that consume them. A template embedded in an installed skill keeps its location relative to that skill. Run the packaged resource tests after changing links or template locations.
