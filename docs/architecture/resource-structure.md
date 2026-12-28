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

Each installed skill directory contains `SKILL.md` and may include assets or scripts that the skill uses. Use a lowercase, kebab-case `ezra-<name>` directory and match it in the `name` field. Skill directories from all modules share one installed directory, so choose a name unique among skills. Preserve the directory structure for links to adjacent assets.

## Agents

Use lowercase, kebab-case filenames in the form `ezra-<role>.toml`. Match the TOML `name` to the filename stem so the role name can be referenced in skill instructions. Agents from all modules share one installed directory, so choose a name unique among agents.

## Templates

Setup uses `foundation/templates/global-index.md.hbs` to generate `<Codex home>/ezra/docs/readme.md` from guide frontmatter. The Handlebars source stays in the package. Templates embedded in skills install with their skill and keep their relative locations. Run the packaged resource tests after changing links or template locations.
