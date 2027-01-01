import { randomUUID } from 'node:crypto';
import {
  chmodSync,
  closeSync,
  linkSync,
  mkdirSync,
  openSync,
  renameSync,
  rmSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { displayPath } from '../project/paths.mjs';
import { canonicalDirectory, currentFile, same, verifyPath } from './filesystem.mjs';
import { planSync } from './plan.mjs';

/** @typedef {import('./plan.mjs').SyncPlan} SyncPlan */
/** @typedef {{ path: string, before: Buffer | undefined, after: Buffer | undefined, verifyBeforeWrite?: () => void }} Change */

/**
 * @param {string} root
 * @param {Change} change
 * @param {() => void} published
 * @param {(() => void) | undefined} guard
 */
function applyChange(root, { path, before, after, verifyBeforeWrite }, published, guard) {
  function verifyTarget() {
    if (!same(currentFile(root, path), before))
      throw new Error(guard ? 'File changed during reinstall.' : 'File changed during setup.');
  }
  verifyTarget();
  if (!after) {
    if (guard) {
      guard();
      verifyTarget();
    }
    unlinkSync(path);
    published();
    return;
  }
  mkdirSync(dirname(path), { recursive: true });
  const temporary = join(dirname(path), `.ezra-${randomUUID()}.tmp`);
  verifyPath(root, temporary);
  // Replacements can contain private text even before the original mode is restored.
  const descriptor = openSync(temporary, 'wx', before ? 0o600 : 0o666);
  try {
    try {
      writeFileSync(descriptor, after);
    } finally {
      closeSync(descriptor);
    }
    if (before) chmodSync(temporary, statSync(path).mode & 0o777);
    if (guard) guard();
    verifyTarget();
    if (!guard) verifyBeforeWrite?.();
    if (before) renameSync(temporary, path);
    else linkSync(temporary, path); // Exclusive publication of a complete, newly created file.
    published();
  } finally {
    try {
      rmSync(temporary, { force: true });
    } catch (error) {
      if (!guard) throw error;
      throw new Error(
        `Cannot clean up "${displayPath(temporary)}". After the CLI stops, check the temporary file and destination. If hard-linked, verify both are regular files with the same device and inode and remove only the temporary entry.`,
        { cause: error },
      );
    }
  }
}

/** @param {string} path */
function conflict(path) {
  throw new Error(`Conflict at "${displayPath(path)}": file changed during reinstall.`);
}

/** @param {SyncPlan} plan */
function verifyRoots(plan) {
  for (const root of /** @type {const} */ (['userHome', 'codexHome'])) {
    if (canonicalDirectory(plan.requested[root]) !== plan[root])
      throw new Error(`Conflict at "${displayPath(plan.requested[root])}": directory changed during reinstall.`);
  }
}

/** @param {SyncPlan} plan @param {'before'|'beforeManifest'|'after'} phase */
function verifyState(plan, phase) {
  verifyRoots(plan);
  // Recheck package validity, alias and name collisions. Never apply the freshly computed plan.
  const current = planSync({ mode: 'reinstall', userHome: plan.userHome, codexHome: plan.codexHome });
  for (const path of new Set([...plan.files.keys(), ...current.files.keys()])) {
    if (!same(plan.files.get(path), current.files.get(path))) conflict(path);
  }
  const expected = new Map(plan.snapshot);
  if (phase !== 'before') {
    for (const change of plan.changes) {
      if (phase === 'beforeManifest' && change.path === plan.manifestPath) continue;
      expected.set(change.path, change.after);
    }
  }
  for (const [path, bytes] of expected) {
    // A retired file no longer appears in the newly published manifest.
    const actual = current.snapshot.has(path) ? current.snapshot.get(path) : plan.readCurrent(path);
    if (!same(actual, bytes)) conflict(path);
  }
  verifyRoots(plan);
}

/** @param {SyncPlan} plan */
function verifyRecords(plan) {
  verifyRoots(plan);
  if (!same(plan.readCurrent(plan.ownerPath), plan.ownership)) conflict(plan.ownerPath);
  if (!same(plan.readCurrent(plan.manifestPath), plan.beforeManifest)) conflict(plan.manifestPath);
}

/** @param {SyncPlan} plan */
export function applySync(plan) {
  const { changes, ownerPath, ownership, readCurrent, rootFor, manifestPath } = plan;
  const recovering = plan.mode === 'reinstall';
  /** @type {string[]} */
  const applied = [];
  let location = 'before writing';
  try {
    if (recovering) verifyState(plan, 'before');
    for (const change of changes) {
      const { path } = change;
      location = 'at "' + displayPath(path) + '"';
      if (recovering) verifyRecords(plan);
      else if (path !== ownerPath && !same(readCurrent(ownerPath), ownership))
        throw new Error('Profile owner changed during setup.');
      const guard = () => {
        if (path === manifestPath) verifyState(plan, 'beforeManifest');
        verifyRecords(plan);
      };
      const published = () => {
        if (recovering && path === manifestPath) {
          for (const adopted of plan.adopted.keys()) applied.push('adopt ' + displayPath(adopted));
        }
        applied.push(displayPath(path));
      };
      applyChange(rootFor(path), change, published, recovering ? guard : undefined);
    }
    location = 'during final verification';
    if (recovering) verifyState(plan, 'after');
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    const report = applied.length ? `Already applied:\n${applied.join('\n')}` : 'No file changes completed.';
    const retry = recovering
      ? "Fix the error and retry 'ezra-ai reinstall --dry-run', then 'ezra-ai reinstall' with the same version and profile."
      : "Fix the error and retry 'ezra-ai setup'.";
    throw new Error(`${recovering ? 'Reinstall' : 'Setup'} stopped ${location}: ${reason}\n${report}\n${retry}`, {
      cause: error,
    });
  }
}
