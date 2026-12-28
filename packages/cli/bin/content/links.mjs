import { dirname, isAbsolute, posix, relative, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

import { decodeHTMLStrict } from 'entities';
import { marked } from 'marked';

/** @param {string} source @param {string} target */
function installedLink(source, target) {
  const path = relative(dirname(source), target);
  if (isAbsolute(path)) return pathToFileURL(target).href;
  return path.split(sep).map(encodeURIComponent).join('/').replaceAll('(', '%28').replaceAll(')', '%29');
}

/**
 * Rewrite authored Markdown links from the resource layout to the actual installation layout.
 * @param {string} source
 * @param {string} content
 * @param {ReadonlyMap<string, string>} targets
 */
export function relocateLinks(source, content, targets) {
  /** @type {{offset: number, uri: string, href: string}[]} */
  const replacements = [];
  const documentScope = { cursor: 0, end: content.length };
  /** @type {WeakMap<import('marked').Token, { cursor: number, end: number }>} */
  const nestedScopes = new WeakMap();
  marked.walkTokens(marked.lexer(content), (token) => {
    if (!['code', 'codespan', 'link', 'image'].includes(token.type)) return;
    const scope = nestedScopes.get(token) ?? documentScope;
    const start = content.indexOf(token.raw, scope.cursor);
    const end = start + token.raw.length;
    const located = start >= 0 && end <= scope.end;
    if (located) scope.cursor = end;
    if (token.type !== 'link' && token.type !== 'image') return;

    if (token.tokens?.length) {
      // Marked visits the parent first, but its descendants still belong to the parent's span.
      const nested = located ? { cursor: start, end } : { cursor: scope.end, end: scope.end };
      marked.walkTokens(token.tokens, (child) => {
        nestedScopes.set(child, nested);
      });
    }

    const href = decodeHTMLStrict(token.href);
    const [path] = href.split(/[?#]/, 1);
    if (!path || path.startsWith('//') || /^[a-z][a-z\d+.-]*:/i.test(path)) return;
    const target = targets.get(posix.resolve('/', posix.dirname(source), decodeURIComponent(path)).slice(1));
    const installedSource = targets.get(source);
    if (!target || !installedSource) throw new Error(`Unresolved link "${href}" in "${source}".`);
    const destination = token.raw.lastIndexOf('](');
    const offset = token.raw.indexOf(token.href, destination + 2);
    if (!located || destination < 0 || offset < 0) {
      throw new Error(`Expected an inline link for "${href}" in "${source}".`);
    }
    replacements.push({
      offset: start + offset,
      uri: installedLink(installedSource, target) + href.slice(path.length),
      href: token.href,
    });
  });

  for (const { offset, uri, href } of replacements.sort((a, b) => b.offset - a.offset)) {
    content = content.slice(0, offset) + uri + content.slice(offset + href.length);
  }
  return content;
}
