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
