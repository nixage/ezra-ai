import { linkSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';

import { createRepository } from '../../testing/repository.mjs';
import { assertNoPathAliases, assertRelativePath, resolveFile } from './paths.mjs';

describe('installation paths', () => {
  let repository: ReturnType<typeof createRepository>;

  beforeEach(() => {
    repository = createRepository({ 'AGENTS.md': 'original' });
  });

  afterEach(() => repository.cleanup());

  it('rejects ambiguous separators and drive paths on every platform', () => {
    expect(() => assertRelativePath('C:/outside.md')).toThrow('C:/outside.md');
    expect(() => assertRelativePath('..\\outside.md')).toThrow('outside.md');
    expect(() => assertRelativePath('ezra//file.md')).toThrow('ezra//file');
    expect(() => assertRelativePath('ezra/./file.md')).toThrow('ezra/./file');
    expect(() => assertRelativePath('ezra/file\0.md')).toThrow('ezra/file');
  });

  it('rejects a dangling file link and a file used as a directory', () => {
    const { projectRoot, root } = repository;
    symlinkSync(join(root, 'missing'), join(projectRoot, 'link.md'));

    expect(() => resolveFile(projectRoot, 'link.md')).toThrow('link.md');
    expect(() => resolveFile(projectRoot, 'AGENTS.md/notes.md')).toThrow('AGENTS.md');
  });

  it('rejects a file sharing its contents through a hard link', () => {
    const { projectRoot } = repository;
    linkSync(join(projectRoot, 'AGENTS.md'), join(projectRoot, 'other.md'));

    expect(() => resolveFile(projectRoot, 'AGENTS.md')).toThrow('hard link');
  });

  it('rejects a case alias of an existing file', () => {
    expect(() => assertNoPathAliases(repository.projectRoot, ['agents.md'])).toThrow('AGENTS.md');
  });
});
