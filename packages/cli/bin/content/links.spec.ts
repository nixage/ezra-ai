import { resolve } from 'node:path';

import { relocateLinks } from './links.mjs';

const source = '.agents/skills/ezra-review/SKILL.md';
const guide = 'docs/foundation/design/review.md';
const preview = '.agents/skills/ezra-review/preview.svg';
const targets = new Map([
  [source, resolve('/profile/user/.agents/skills/ezra-review/SKILL.md')],
  [guide, resolve('/profile/codex/ezra/docs/foundation/design/review & check.md')],
  [preview, resolve('/profile/user/.agents/skills/ezra-review/preview image.svg')],
]);

it('relocates cross-profile Markdown links while preserving a fragment and title', () => {
  const result = relocateLinks(
    source,
    '[Review](../../../docs/foundation/design/review.md#check "Verify the result")',
    targets,
  );

  expect(result).toBe(
    '[Review](../../../../codex/ezra/docs/foundation/design/review%20%26%20check.md#check "Verify the result")',
  );
});

it('leaves code examples, external links, and local fragments intact', () => {
  const link = '[Review](../../../docs/foundation/design/review.md)';
  const sample = ['```md', link, '```', '', '[Web](https://example.com/)', '[Below](#example)', ''].join('\n');
  const result = relocateLinks(source, sample + '\n' + link, targets);

  expect(result).toBe(sample + '\n[Review](../../../../codex/ezra/docs/foundation/design/review%20%26%20check.md)');
});

it('relocates both destinations of a linked image and continues after the link', () => {
  const result = relocateLinks(
    source,
    '[![Preview](preview.svg "Thumbnail")](../../../docs/foundation/design/review.md#check "Open guide")\n\n![Preview](preview.svg "Thumbnail")',
    targets,
  );

  expect(result).toBe(
    '[![Preview](preview%20image.svg "Thumbnail")](../../../../codex/ezra/docs/foundation/design/review%20%26%20check.md#check "Open guide")\n\n![Preview](preview%20image.svg "Thumbnail")',
  );
});

it('relocates images inside an external link while preserving lookalikes in inline code', () => {
  const result = relocateLinks(
    source,
    '[`![Preview](preview.svg)` **![Preview](preview.svg)** ![Preview](preview.svg)](https://example.com)',
    targets,
  );

  expect(result).toBe(
    '[`![Preview](preview.svg)` **![Preview](preview%20image.svg)** ![Preview](preview%20image.svg)](https://example.com)',
  );
});

it('reports the original file when a shared target is missing', () => {
  expect(() => relocateLinks(source, '[Missing](missing.md)', targets)).toThrow(
    `Unresolved link "missing.md" in "${source}"`,
  );
});
