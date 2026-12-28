import { posix } from 'node:path';

import { parse } from 'smol-toml';

import { displayPath } from '../project/paths.mjs';

/**
 * @param {string} path
 * @param {Buffer} bytes
 */
export function agentFields(path, bytes) {
  try {
    return parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    throw new Error(`Invalid TOML in "${displayPath(path)}".`);
  }
}

/**
 * Shared role names must be predictable from their installed path.
 * @param {string} path
 * @param {Buffer} bytes
 */
export function validateAgent(path, bytes) {
  const fields = agentFields(path, bytes);
  for (const key of ['name', 'description', 'developer_instructions']) {
    const value = fields[key];
    if (typeof value !== 'string' || !value.trim()) {
      throw new Error(`Expected non-empty text for "${key}" in "${displayPath(path)}".`);
    }
  }
  const name = posix.basename(path, '.toml');
  if (fields['name'] !== name) {
    throw new Error(`Expected agent name "${displayPath(name)}" in "${displayPath(path)}".`);
  }
  return name;
}
