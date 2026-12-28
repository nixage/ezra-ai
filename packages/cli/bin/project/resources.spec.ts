import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { fixtureResources } from '../../testing/repository.mjs';
import { availableModules, mapResources } from './resources.mjs';

describe('mapResources', () => {
  it('maps Foundation guides and keeps templates separate from output files', () => {
    const { files, templates } = mapResources([], fixtureResources);

    expect(files.get('docs/foundation/testing/principles.md')).toBe(
      join(fixtureResources, 'foundation/testing/knowledge/principles.md'),
    );
    expect([...templates.keys()]).toEqual(['global-index.md.hbs']);
    expect(templates.get('global-index.md.hbs')).toBe(
      join(fixtureResources, 'foundation/templates/global-index.md.hbs'),
    );
    expect(files.has('AGENTS.md')).toBe(false);
  });

  it('adds a selected guide and keeps the Foundation resources', () => {
    const foundation = mapResources([], fixtureResources);
    const withJest = mapResources(['jest'], fixtureResources);

    for (const [path, source] of foundation.files) expect(withJest.files.get(path)).toBe(source);
    expect(withJest.files.get('docs/jest/mocking/mocks.md')).toBe(
      join(fixtureResources, 'jest/mocking/knowledge/mocks.md'),
    );
  });

  describe('module selection', () => {
    let root: string;

    function resource(path: string) {
      const source = join(root, path);
      mkdirSync(dirname(source), { recursive: true });
      writeFileSync(source, 'example');
      return source;
    }

    beforeEach(() => {
      root = realpathSync(mkdtempSync(join(tmpdir(), 'ezra-ai-resources-')));
      mkdirSync(join(root, 'foundation'));
    });

    afterEach(() => {
      rmSync(root, { recursive: true, force: true });
    });

    it('offers modules with guides, skills or standalone agent definitions', () => {
      resource('foundation/testing/knowledge/rules.md');
      resource('jest/mocking/knowledge/mocks.md');
      resource('angular/components/skills/create-component/SKILL.md');
      resource('capacitor/mobile/agents/em-mobile.toml');
      resource('playwright/.gitkeep');
      resource('playwright/testing/agents/examples/ignored.toml');
      resource('playwright/testing/agents/notes.md');
      resource('typescript/types/knowledge/.gitkeep');
      resource('ai/cli/knowledge/cli.md');

      expect(availableModules(root)).toEqual(['angular', 'capacitor', 'jest']);
    });

    it('maps selected agents beside each other and keeps skill assets inside their skill', () => {
      const shared = resource('foundation/design/agents/em-architect.toml');
      const optional = resource('jest/testing/agents/em-test.toml');
      const asset = resource('foundation/design/skills/em-review/agents/openai.yaml');
      resource('foundation/design/agents/examples/em-example.toml');
      resource('foundation/design/agents/README.md');
      resource('angular/testing/agents/em-angular.toml');

      const { files } = mapResources(['jest'], root);

      expect(files).toEqual(
        new Map([
          ['.codex/agents/em-architect.toml', shared],
          ['.codex/agents/em-test.toml', optional],
          ['.agents/skills/em-review/agents/openai.yaml', asset],
        ]),
      );
    });

    it('rejects two modules claiming the same agent', () => {
      const first = resource('foundation/design/agents/em-critic.toml');
      const second = resource('jest/testing/agents/em-critic.toml');

      expect(() => mapResources(['jest'], root)).toThrow(
        `".codex/agents/em-critic.toml" has two sources, "${first}" and "${second}"`,
      );
    });

    it('only maps Foundation documents and skills when no module is selected', () => {
      const document = resource('foundation/testing/knowledge/rules.md');
      const skill = resource('foundation/testing/skills/test/SKILL.md');
      resource('foundation/templates/global-index.md.hbs');
      resource('jest/mocking/knowledge/mocks.md');

      const { files } = mapResources([], root);

      expect(files).toEqual(
        new Map([
          ['docs/foundation/testing/rules.md', document],
          ['.agents/skills/test/SKILL.md', skill],
        ]),
      );
    });

    it('removes only the structural knowledge segment and keeps every file in a skill', () => {
      const document = resource('jest/mocking/knowledge/spies/knowledge/methods.md');
      const test = resource('foundation/testing/skills/test/SKILL.md');
      const review = resource('foundation/testing/skills/review-test/SKILL.md');
      const example = resource('foundation/testing/skills/test/examples/input.json');
      resource('angular/components/knowledge/fixtures.md');

      const { files } = mapResources(['jest'], root);

      expect(files).toEqual(
        new Map([
          ['docs/jest/mocking/spies/knowledge/methods.md', document],
          ['.agents/skills/test/SKILL.md', test],
          ['.agents/skills/test/examples/input.json', example],
          ['.agents/skills/review-test/SKILL.md', review],
        ]),
      );
    });

    it('returns the same ordered mappings regardless of module order', () => {
      resource('jest/timers/knowledge/timers.md');
      resource('angular/components/knowledge/fixtures.md');

      const first = mapResources(['jest', 'angular'], root);
      const second = mapResources(['angular', 'jest'], root);

      expect([...first.files]).toEqual([...second.files]);
      expect(first.files.size).toBe(2);
    });

    it('reports the shared target and both sources for conflicting skills', () => {
      const first = resource('foundation/testing/skills/test/SKILL.md');
      const second = resource('jest/mocking/skills/test/SKILL.md');

      expect(() => mapResources(['jest'], root)).toThrow(
        `".agents/skills/test/SKILL.md" has two sources, "${first}" and "${second}"`,
      );
    });

    it('does not merge different files from two skills with the same name', () => {
      resource('foundation/testing/skills/test/SKILL.md');
      resource('jest/mocking/skills/test/examples/input.json');

      expect(() => mapResources(['jest'], root)).toThrow('.agents/skills/test');
    });

    it('rejects skill directories that differ only by case across modules', () => {
      resource('foundation/testing/skills/test/SKILL.md');
      resource('jest/mocking/skills/TEST/SKILL.md');

      expect(() => mapResources(['jest'], root)).toThrow('.agents/skills/test');
    });

    it('does not traverse a linked resources root', () => {
      const link = join(root, 'linked');
      symlinkSync(fixtureResources, link, 'dir');

      expect(() => mapResources([], link)).toThrow('symbolic link');
    });

    it('rejects an unavailable module instead of silently returning Foundation', () => {
      expect(() => mapResources(['jest'], root)).toThrow('jest');
    });

    it('treats a placeholder directory as an unavailable module', () => {
      resource('angular/.gitkeep');

      expect(() => mapResources(['angular'], root)).toThrow('angular');
    });

    it('rejects Foundation as an explicit optional module', () => {
      expect(() => mapResources(['foundation'], root)).toThrow('foundation');
    });

    it('requires a module identifier even when a path resolves to an available module', () => {
      resource('jest/mocking/knowledge/mocks.md');

      expect(() => mapResources(['foundation/../jest'], root)).toThrow('foundation/../jest');
    });
  });
});
