import { globSync } from 'node:fs';
import { join, sep } from 'node:path';

import { fixtureResources } from '../../testing/repository.mjs';
import { availableModules, mapResources } from './resources.mjs';

const optional = ['angular', 'capacitor', 'jest', 'playwright', 'typescript'];
const skills = ['review-test', 'test'];

function expectedResources(modules: string[]) {
  const files = new Map<string, string>();
  for (const id of ['foundation', ...modules]) {
    const cwd = join(fixtureResources, id);
    for (const file of globSync('*/knowledge/**/*.md', { cwd })) {
      const target = file.split(sep).join('/').replace('/knowledge/', '/');
      files.set(`docs/${id}/${target}`, join(cwd, file));
    }
  }
  for (const name of skills) {
    files.set(`.agents/skills/${name}/SKILL.md`, join(fixtureResources, 'foundation/testing/skills', name, 'SKILL.md'));
  }
  return files;
}

describe('module combinations with fixture guides', () => {
  const foundationTemplates = mapResources([], fixtureResources).templates;
  const selections: string[][] = [[]];
  for (const id of optional) {
    selections.push(...selections.map((modules) => [...modules, id]));
  }

  it('covers all 32 selections of the five available modules', () => {
    expect(availableModules(fixtureResources)).toEqual(optional);
    expect(new Set(selections.map((modules) => modules.join(','))).size).toBe(32);
  });

  for (const modules of selections) {
    it(`maps only Foundation and [${modules.join(', ')}] in a stable order`, () => {
      const selected = mapResources(modules, fixtureResources);
      const reversed = mapResources([...modules].reverse(), fixtureResources);

      expect(selected.files).toEqual(expectedResources(modules));
      expect(selected.managedSkills).toEqual(new Set(skills));
      expect(selected.templates).toEqual(foundationTemplates);
      expect([...reversed.files]).toEqual([...selected.files]);
    });
  }
});
