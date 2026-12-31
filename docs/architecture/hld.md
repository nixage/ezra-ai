---
title: Ezra Architecture
description: How Ezra packages shared resources and installs them for a Codex profile.
---

# Ezra Architecture

Ezra installs a set of shared engineering resources for Codex. Project teams keep their own instructions in the repository. Each installation belongs to a single Codex home per OS user.

## Distribution Model

The `cli` Nx project contains the `ezra-ai` command, its resource sources, and their checks. The CLI build bundles
the command and resources in the `@ezra-ai/cli` npm package. See
[Build and Release](../development/build-and-release.md) for archive verification.

## Setup

The CLI resolves the selected Codex home, maps resources to the destinations in the [CLI reference](../reference/cli.md#setup), renders the guides index, and rewrites resource links for their installed locations. It computes every change before applying the [installation plan](synchronization.md#planning-changes). Codex loads the installed skills and agent definitions when a session starts.

## Content Ownership

The manifest records the paths and hashes of managed files. Setup checks those hashes before replacing or removing existing files and accepts a tracked file that already has the expected bytes. The ownership record locks the shared skill directory to one Codex home. Ezra owns only its marked block in the profile's `AGENTS.md`. Users maintain the rest of that file, project instructions, and personal Codex configuration.

Discussions and plans belong to the user. Their independent resolvers use the same checkout key under
[separate directories](../reference/configuration.md#plan-storage) in the selected profile. Brainstorming
owns discussion validation. New plans record the confirmed discussion's task slug. Existing plans can be
reviewed and executed without a discussion, subject to the plan's own approval rules. Setup preserves both
kinds of user data.
