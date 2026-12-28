import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';

// Descriptor 3 belongs to the test runner. Keep the CLI's stdout and stderr intact.
const report = fs.writeSync;
const { O_WRONLY, O_RDWR, O_CREAT, O_TRUNC, O_APPEND } = fs.constants;

/** @param {string | number | undefined} flags */
function opensForWriting(flags) {
  if (typeof flags === 'number') return Boolean(flags & (O_WRONLY | O_RDWR | O_CREAT | O_TRUNC | O_APPEND));
  return /[wa+]/.test(flags ?? 'r');
}

/**
 * @param {object} api
 * @param {string} name
 */
function track(api, name) {
  const original = Reflect.get(api, name);
  if (typeof original !== 'function') return;

  Reflect.set(
    api,
    name,
    new Proxy(original, {
      apply(method, receiver, args) {
        if (!name.startsWith('open') || opensForWriting(args[1])) {
          report(3, name + '\n');
        }
        return Reflect.apply(method, receiver, args);
      },
    }),
  );
}

for (const name of [
  'open',
  'writeFile',
  'appendFile',
  'truncate',
  'chmod',
  'fchmod',
  'lchmod',
  'createWriteStream',
  'mkdir',
  'mkdtemp',
  'mkdtempDisposable',
  'copyFile',
  'cp',
  'link',
  'symlink',
  'rename',
  'rm',
  'rmdir',
  'unlink',
]) {
  track(fs, name);
  track(fs, name + 'Sync');
  track(fs.promises, name);
}

syncBuiltinESMExports();
