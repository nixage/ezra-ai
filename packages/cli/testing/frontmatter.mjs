import { parse } from 'yaml';

/**
 * Read the generated YAML independently of the CLI's metadata reader.
 * @param {Buffer | string | null | undefined} content
 * @returns {unknown}
 */
export function frontmatter(content) {
  const yaml = /^---\r?\n([\s\S]+?)\r?\n---(?:\r?\n|$)/.exec(String(content))?.[1];
  if (!yaml) throw new Error('Missing YAML frontmatter');
  return parse(yaml);
}
