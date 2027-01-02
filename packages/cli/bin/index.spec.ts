import toolkit from '../package.json' with { type: 'json' };
import { createRepository } from '../testing/repository.mjs';

describe('ezra-ai', () => {
  let repository: ReturnType<typeof createRepository>;

  beforeEach(() => {
    repository = createRepository({ 'package.json': '{"version":"999.0.0"}' });
  });

  afterEach(() => repository.cleanup());

  it('shows the setup command without requiring a profile', () => {
    const result = repository.run();

    expect(result.status).toBe(0);
    expect(result.stdout).toContain('Usage: ezra-ai');
    expect(result.stdout).toContain('setup');
    expect(result.writes).toEqual([]);
  });

  it('describes recovery and rejects setup-only flags without touching a profile', () => {
    expect(repository.run('--help').stdout).toContain('reinstall');
    const help = repository.run('reinstall', '--help');
    expect(help.status).toBe(0);
    expect(help.stdout).toContain('--dry-run');
    expect(help.stdout).toContain('--yes');
    expect(help.writes).toEqual([]);
    const unknown = repository.run('reinstall', '--force');
    expect(unknown.status).toBe(1);
    expect(unknown.stderr).toContain('--force');
    expect(unknown.writes).toEqual([]);
  });

  it('reports the installed package version', () => {
    const result = repository.run('--version');

    expect(result.status).toBe(0);
    expect(result.stdout.trim()).toBe(toolkit.version);
    expect(result.writes).toEqual([]);
  });

  it('reports an unknown command even when followed by help', () => {
    const result = repository.run('sync', '--help');

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("unknown command 'sync'");
    expect(result.stderr).toContain('ezra-ai --help');
    expect(result.writes).toEqual([]);
  });
});
