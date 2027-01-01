---
title: Setup and Recovery
description: How Ezra plans global changes, protects personal files, and reports interrupted installs.
---

# Setup and Recovery

## Planning Changes

Setup builds expected files from the bundled resources and compares them with the files on disk. It checks ownership, collisions, resource links, and the managed instructions block before applying changes. `ezra-ai setup --dry-run` performs the same checks without writing files. It reports the first conflict it encounters and prints the action list only after planning succeeds.

## Manifest

The manifest in `<Codex home>/ezra/manifest.json` records the release and SHA-256 hashes of managed files and the Ezra instructions block. Setup writes it after updating resources and instructions. It can replace or remove an existing tracked file when its bytes match the recorded hash. A tracked file that already matches the expected bytes needs no rewrite, even if the recorded hash is older. A missing resource is recreated if the package still provides it. Other contents at a managed destination cause a conflict unless `--force` can adopt an untracked resource that already matches its expected path and bytes.

When updating from the former `ezra/docs/global/` layout, setup creates guides and the index under `ezra/docs/` and updates the managed instructions link. It deletes old files whose paths and hashes match the manifest. A modified tracked file blocks setup, and personal files at other paths stay in place.

## File System Boundaries

Setup targets global skills under the OS user's home and the configured Codex home. On the first install, setup writes the ownership record before any resources, so an interruption can reserve the profile before the manifest exists. Retry in the same profile. Setup updates only the Ezra block in the profile's `AGENTS.md`.

Discussions under `ezra/brainstorms/` and plans under `ezra/plans/` are user-managed. When a validator
moves between skills, setup replaces its unchanged managed copy through the manifest. It leaves old
discussions under `ezra/plans/<project-key>/brainstorms/` untouched. Skills ignore those files.

## Resolving Conflicts

Use `ezra-ai setup --dry-run` to identify the next path that needs attention. For a duplicate skill or role, review the other definition, then move or rename it if it should be kept. For edits inside the managed instructions block, save the custom text outside the block before removing the conflicting block. Keep the original personal text. An active `AGENTS.override.md` takes precedence over the global `AGENTS.md` and blocks setup. Decide which instructions should be active before repeating setup.

## Restoring Managed Files

Use `ezra-ai reinstall --dry-run` to inspect an existing installation. Check the CLI version and profile, then review every path marked `restore`. For example, if you edited a managed `SKILL.md` and created a personal `notes.md` beside it, reinstall replaces the skill and keeps the notes. It also restores a missing Ezra block or replaces the text between a single ordered pair of Ezra markers. All bytes outside the block stay intact.

Keep each marker on its own line with no indentation or trailing spaces. If the markers are ambiguous, save your personal instructions and check the block boundaries before retrying. If `CODEX_HOME` is a symbolic link, keep it pointed at the same profile throughout recovery.

Save any local edits you want to keep before running `ezra-ai reinstall`. Confirm with `y` or `yes` to apply the changes. Ezra makes no backup. A changed obsolete file blocks recovery. Move it to a personal location before retrying. An untracked file at an expected path also blocks recovery unless its bytes match exactly. In that case, review the `adopt` action carefully. Once recorded, the file can be updated or retired like any other managed resource.

Reinstall needs a valid owner and manifest. If another profile owns Ezra, select that profile. If a first setup was interrupted before it wrote the manifest, follow [Interrupted Writes](#interrupted-writes). If installation records were lost or damaged, recover the matching records from a trusted backup. A filename alone cannot establish ownership.

If a release needs a directory where the manifest records a file, reinstall stops before writing, even if the file is missing. Use a release with a compatible layout. Keep the manifest intact so Ezra can still identify managed files.

Avoid editing resources or running another install during recovery. Ezra rechecks the preview before writing, checks each destination before changing it and verifies the final contents even when the manifest needs no update. A concurrent edit between the last read and replacement or deletion can still be lost unnoticed.

### Retrying Reinstall

On failure, check the reported path and the list of completed actions. Those changes remain on disk. Even a newly written manifest can be followed by a verification error.

1. Fix the cause and save any personal edits elsewhere. Use the same CLI version and profile throughout the retry.
2. Run `ezra-ai reinstall --dry-run` and review the actions. A newly published file missing from the previous manifest can be adopted if it still matches the package.
3. Run `ezra-ai reinstall` and confirm. A successful retry leaves no changes for the next preview.

## Interrupted Writes

1. Fix the reported write error. The CLI lists completed writes when it catches a write error.
2. Run `ezra-ai setup --dry-run` in the same profile with the same package version. After an interrupted update, the previous manifest lets setup recognize tracked files and the managed block when they already match the new release. After an interrupted first install, the owner record can exist without a manifest, so files published before the failure are untracked. In either case, `ezra-ai setup --force --dry-run` previews adoption of untracked resources that exactly match their intended paths and bytes. Review other contents and move them aside if needed. An Ezra block without a manifest still blocks setup with `--force`. Remove only the confirmed Ezra block and keep any personal text.
3. Review the preview and rerun setup with the same options, omitting `--dry-run`. A second successful setup reports no changes.

If either command stops during publication or cleanup, a `.ezra-*.tmp` entry in the destination directory can remain hard-linked to the published file. Both commands reject a destination with multiple hard links. Once the CLI has stopped, verify that both entries are regular files with the same device and inode. If they are, remove only the temporary entry and keep the destination file, then run the preview again.
