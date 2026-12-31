import { renderTemplate } from '../bin/content/markdown.mjs';
import { mapResources } from '../bin/project/resources.mjs';

const { templates } = mapResources([]);

function render(template: string, data: Record<string, unknown> = {}) {
  return renderTemplate(templates, `${template}.md.hbs`, data);
}

function topicTable(heading: string, ...rows: string[]) {
  return [heading, '', '| Document | When to read |', '| --- | --- |', ...rows].join('\n');
}

describe('Foundation templates', () => {
  it('omits document tables when no shared documents are available', () => {
    const index = render('global-index', { modules: [] });

    expect(index).toContain('Do not edit');
    expect(index).not.toContain('| Document |');
    expect(index).toContain('No shared documents are available.');
    expect(index).not.toContain('ai-toolkit');
  });

  it('groups direct links and reading guidance by module and topic', () => {
    const principles = {
      title: 'Test levels',
      path: 'foundation/testing/principles.md',
      description: 'When choosing a test level.',
    };
    const mocks = {
      title: 'Mocks & spies',
      path: 'jest/mocking/mocks.md',
      description: 'When checking `jest.fn()` calls.',
    };
    const timers = { title: 'Fake timers', path: 'jest/timers/fake-timers.md', description: 'When advancing time.' };

    const index = render('global-index', {
      modules: [
        { name: 'Foundation', topics: [{ name: 'Testing', documents: [principles] }] },
        {
          name: 'Jest',
          topics: [
            { name: 'Mocking', documents: [mocks] },
            { name: 'Timers', documents: [timers] },
          ],
        },
      ],
    });

    expect(index.match(/^##+ .+$/gm)).toEqual(['## Foundation', '### Testing', '## Jest', '### Mocking', '### Timers']);
    expect(index).toContain(
      topicTable('### Testing', '| [Test levels](foundation/testing/principles.md) | When choosing a test level. |'),
    );
    expect(index).toContain(
      topicTable('### Mocking', '| [Mocks & spies](jest/mocking/mocks.md) | When checking `jest.fn()` calls. |'),
    );
    expect(index).toContain(
      topicTable('### Timers', '| [Fake timers](jest/timers/fake-timers.md) | When advancing time. |'),
    );
  });
});
