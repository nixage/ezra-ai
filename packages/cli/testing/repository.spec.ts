import fs from 'node:fs';
import { join } from 'node:path';

import { createRepository } from './repository.mjs';

describe('CLI test repository', () => {
  let repository: ReturnType<typeof createRepository>;

  beforeEach(() => {
    repository = createRepository({ 'docs/reference/data.bin': Buffer.from([0, 255]) });
  });

  afterEach(() => {
    repository.cleanup();
  });

  it('rejects setup files outside the consumer', () => {
    expect(() => createRepository({ '../unexpected': 'outside' })).toThrow('../unexpected');
  });

  it('compares relative paths and raw bytes independently of the installed package', () => {
    const result = repository.runNode(
      '--input-type=module',
      '--eval',
      `
      import { writeFileSync } from 'node:fs';
      writeFileSync('docs/reference/data.bin', Buffer.from([0, 254]));
      writeFileSync('new.md', '');
    `,
    );

    expect(result.status).toBe(0);
    expect(result.before).toEqual(
      new Map<string, Buffer | null>([
        ['docs', null],
        ['docs/reference', null],
        ['docs/reference/data.bin', Buffer.from([0, 255])],
      ]),
    );
    expect(result.after.get('docs/reference/data.bin')).toEqual(Buffer.from([0, 254]));
    expect(result.after.get('new.md')).toEqual(Buffer.alloc(0));
  });

  it('detects an identical rewrite and a temporary file removed before exit', () => {
    const result = repository.runNode(
      '--input-type=module',
      '--eval',
      `
      import { writeFileSync } from 'node:fs';
      import { writeFile, rename, unlink } from 'node:fs/promises';
      writeFileSync('docs/reference/data.bin', Buffer.from([0, 255]));
      await writeFile('temporary', '');
      await rename('temporary', 'renamed');
      await unlink('renamed');
    `,
    );

    expect(result.status).toBe(0);
    expect(result.after).toEqual(result.before);
    expect(result.writes).toEqual(expect.arrayContaining(['writeFileSync', 'writeFile', 'rename', 'unlink']));
  });

  it('detects permission changes by path and file descriptor even when the bytes stay the same', () => {
    const file = join(repository.projectRoot, 'docs/reference/data.bin');
    fs.chmodSync(file, 0o600);

    const result = repository.runNode(
      '--input-type=module',
      '--eval',
      `
      import { chmod, chmodSync, closeSync, fchmod, fchmodSync, openSync } from 'node:fs';
      import { chmod as chmodAsync } from 'node:fs/promises';
      import { promisify } from 'node:util';

      const path = 'docs/reference/data.bin';
      await promisify(chmod)(path, 0o400);
      chmodSync(path, 0o600);
      await chmodAsync(path, 0o400);
      const fd = openSync(path, 'r');
      try {
        await promisify(fchmod)(fd, 0o600);
        fchmodSync(fd, 0o400);
      } finally {
        closeSync(fd);
      }
    `,
    );

    expect(result.status).toBe(0);
    expect(fs.statSync(file).mode & 0o200).toBe(0);
    expect(result.after).toEqual(result.before);
    expect(result.writes).toEqual(['chmod', 'chmodSync', 'chmod', 'fchmod', 'fchmodSync']);
  });

  if ('mkdtempDisposableSync' in fs) {
    it('detects a disposable directory removed before exit', () => {
      const result = repository.runNode('--eval', "require('node:fs').mkdtempDisposableSync('temp-').remove()");

      expect(result.status).toBe(0);
      expect(result.after).toEqual(result.before);
      expect(result.writes).toContain('mkdtempDisposableSync');
    });
  }
});
