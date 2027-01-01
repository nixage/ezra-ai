import { readFileSync } from 'node:fs';

import Handlebars from 'handlebars';
import { parse } from 'yaml';

/**
 * @param {ReadonlyMap<string, string>} templates
 * @param {string} name
 * @param {Record<string, unknown>} data
 */
export function renderTemplate(templates, name, data = {}) {
  const source = templates.get(name);
  if (!source) throw new Error(`Missing Foundation template "${name}".`);
  return Handlebars.compile(readFileSync(source, 'utf8'), { strict: true })(data);
}

/**
 * @param {string} content
 * @param {string} path
 * @returns {Record<string, unknown>}
 */
export function frontmatter(content, path) {
  const [prefix, header, body] = content.replace(/^\uFEFF/, '').split(/^---[ \t]*\r?$/m, 3);
  if (prefix !== '' || header === undefined || body === undefined) return {};
  try {
    // Parser warnings include source lines. Keep syntax errors fatal without printing excerpts.
    const value = parse(header, { logLevel: 'error' });
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  } catch (error) {
    throw new Error(`Invalid YAML frontmatter in "${path}".`, { cause: error });
  }
}

/** @param {string} text */
export function markdownText(text) {
  return text
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[\\[\]|*_`~<>#]|&(?=[a-zA-Z][a-zA-Z0-9]*;)/g, '\\$&');
}

/**
 * @param {string} path
 * @param {string} content
 */
export function documentMetadata(path, content) {
  const fields = frontmatter(content, path);
  /** @param {string} field */
  function required(field) {
    const value = fields[field];
    if (typeof value !== 'string' || !value.trim()) {
      throw new Error(`Expected non-empty text for "${field}" in "${path}".`);
    }
    return value;
  }

  return { title: required('title'), description: required('description') };
}

/**
 * @param {string} path
 * @param {string} content
 * @param {string} relativePath
 */
export function documentRow(path, content, relativePath) {
  const { title, description } = documentMetadata(path, content);
  // Parentheses delimit a Markdown link but encodeURIComponent leaves them unescaped.
  const link = relativePath.split('/').map(encodeURIComponent).join('/').replaceAll('(', '%28').replaceAll(')', '%29');
  return { title: markdownText(title), description: markdownText(description), path: link };
}
