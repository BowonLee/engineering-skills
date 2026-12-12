import fs from 'node:fs/promises';
import path from 'node:path';

const quotedKey = /^(?:"(?:[^"\\]|\\.)*"|'[^']*'|[A-Za-z0-9_-]+)/;
const basicString = /^"(?:[^"\\\x00-\x1f\x7f]|\\(?:["\\bfnrt]|u[0-9a-fA-F]{4}|U[0-9a-fA-F]{8}))*"$/;
const literalString = /^'[^'\x00-\x1f\x7f]*'$/;
const utf8 = new TextDecoder('utf-8', { fatal: true });
const rustTrim = (text) => text.replace(/^\p{White_Space}+|\p{White_Space}+$/gu, '');

function uninspectable(file, detail) {
  return new Error(`uninspectable role inventory at ${file}: ${detail}`);
}

function decodeString(source, file, allowLiteral = false) {
  if (allowLiteral && literalString.test(source)) return source.slice(1, -1);
  if (!basicString.test(source)) throw uninspectable(file, 'expected a single-line TOML string');
  return source.slice(1, -1).replace(/\\(?:u[0-9a-fA-F]{4}|U[0-9a-fA-F]{8}|.)/g, (escape) => {
    if (escape[1] !== 'u' && escape[1] !== 'U') {
      return JSON.parse(`"${escape}"`);
    }
    const point = Number.parseInt(escape.slice(2), 16);
    if (point > 0x10ffff || (point >= 0xd800 && point <= 0xdfff)) {
      throw uninspectable(file, 'invalid Unicode scalar in TOML string');
    }
    return String.fromCodePoint(point);
  });
}

function readKey(source, file) {
  const parts = [];
  let quoted = false;
  let remaining = source.trim();
  while (remaining) {
    const match = quotedKey.exec(remaining);
    if (!match) throw uninspectable(file, 'ambiguous TOML key or table');
    const [part] = match;
    const isQuoted = part.startsWith('"') || part.startsWith("'");
    parts.push(isQuoted ? decodeString(part, file, true) : part);
    quoted ||= isQuoted;
    remaining = remaining.slice(part.length).trimStart();
    if (!remaining) return { parts, quoted };
    if (!remaining.startsWith('.')) break;
    remaining = remaining.slice(1).trimStart();
  }
  throw uninspectable(file, 'ambiguous TOML key or table');
}

// Split statements without treating comments, strings or nested values as keys.
function statements(source, file) {
  const result = [];
  const brackets = [];
  let statement = '';
  let quote;
  let multiline = false;
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (quote) {
      statement += char;
      if (quote === '"' && char === '\\') {
        if (source[index + 1] === '\n' && !multiline) throw uninspectable(file, 'newline in TOML string');
        statement += source[++index] ?? '';
      } else if (char === quote && !multiline) {
        quote = undefined;
      } else if (multiline && source.startsWith(quote.repeat(3), index)) {
        let length = 3;
        while (length < 5 && source[index + length] === quote) length += 1;
        statement += quote.repeat(length - 1);
        index += length - 1;
        quote = undefined;
      } else if (char === '\n' && !multiline) {
        throw uninspectable(file, 'unterminated TOML string');
      }
      continue;
    }

    if (char === '"' || char === "'") {
      quote = char;
      multiline = source.startsWith(char.repeat(3), index);
      statement += multiline ? char.repeat(3) : char;
      if (multiline) index += 2;
      continue;
    }
    if (char === '#') {
      while (index + 1 < source.length && source[index + 1] !== '\n') index += 1;
      continue;
    }
    if (char === '[' || char === '{') brackets.push(char);
    if ((char === ']' || char === '}') && brackets.pop() !== (char === ']' ? '[' : '{')) {
      throw uninspectable(file, 'unbalanced TOML value or table');
    }
    if (char === '\n' && !brackets.length) {
      if (statement.trim()) result.push(statement.trim());
      statement = '';
    } else {
      statement += char;
    }
  }
  if (quote || brackets.length) throw uninspectable(file, 'unterminated TOML string or table');
  if (statement.trim()) result.push(statement.trim());
  return result;
}

function parseStatement(statement, file) {
  if (statement.startsWith('[')) {
    const array = statement.startsWith('[[');
    const end = array ? ']]' : ']';
    if (!statement.endsWith(end) || statement.includes('\n')) throw uninspectable(file, 'ambiguous TOML table');
    return { ...readKey(statement.slice(end.length, -end.length), file), table: true, array };
  }
  // Read the key one token at a time because quoted keys can contain '='.
  const first = /^(?:"(?:[^"\\]|\\.)*"|'[^']*'|[^=])*?=/.exec(statement);
  if (!first) throw uninspectable(file, 'expected a TOML assignment');
  const value = statement.slice(first[0].length).trim();
  if (!value) throw uninspectable(file, 'missing TOML value');
  return { ...readKey(first[0].slice(0, -1), file), value };
}

export function readRoleName(source, file, fallback) {
  let inTable = false;
  let name;
  for (const statement of statements(source, file)) {
    const entry = parseStatement(statement, file);
    if (entry.table) {
      if (entry.parts[0] === 'name') throw uninspectable(file, 'ambiguous top-level name');
      inTable = true;
    } else if (!inTable && entry.parts[0] === 'name') {
      if (name !== undefined || entry.parts.length !== 1) throw uninspectable(file, 'ambiguous top-level name');
      name = rustTrim(decodeString(entry.value, file, true));
      if (!name) throw uninspectable(file, 'top-level name is blank');
    }
  }
  if (name === undefined && fallback === undefined) throw uninspectable(file, 'missing top-level name');
  return name ?? fallback;
}

async function readToml(file) {
  try {
    if (!(await fs.lstat(file)).isFile()) throw new Error('expected a regular file');
    return utf8.decode(await fs.readFile(file));
  } catch (error) {
    throw uninspectable(file, error.message);
  }
}

async function projectRegistrations(config) {
  try {
    await fs.lstat(config);
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw uninspectable(config, error.message);
  }

  const registrations = new Map();
  let registration;
  let table = [];
  for (const statement of statements(await readToml(config), config)) {
    const entry = parseStatement(statement, config);
    const [section, alias] = entry.parts;
    if (entry.table) {
      table = entry.parts;
      registration = undefined;
      if (section !== 'agents') continue;
      if (entry.array || entry.quoted || entry.parts.length > 2) {
        throw uninspectable(config, 'use a simple [agents.<bare-id>] registration');
      }
      if (alias === undefined) continue;
      if (registrations.has(alias)) throw uninspectable(config, `duplicate registration ${alias}`);
      registration = { alias };
      registrations.set(alias, registration);
      continue;
    }

    if ((table.length === 0 && section === 'agents') || (table[0] === 'agents' && entry.parts.length !== 1)) {
      throw uninspectable(config, 'ambiguous agents registration syntax');
    }
    if (!registration || section !== 'config_file') {
      if (table[0] === 'agents' && !registration && !/^(?:[0-9]+|true|false)$/.test(entry.value)) {
        throw uninspectable(config, 'ambiguous entry in [agents]');
      }
      continue;
    }
    if (entry.quoted || registration.reference) {
      throw uninspectable(config, `ambiguous config_file for ${registration.alias}`);
    }
    const reference = decodeString(entry.value, config);
    if (!reference.trim() || /[\x00-\x1f\x7f]/.test(reference) || reference.startsWith('~')) {
      throw uninspectable(config, `unsupported config_file path for ${registration.alias}`);
    }
    registration.reference = path.resolve(path.dirname(config), reference);
  }
  return Promise.all([...registrations.values()].map(async ({ alias, reference }) => {
    const name = reference ? readRoleName(await readToml(reference), reference, alias) : alias;
    return {
      name,
      source: 'config-file',
      path: config,
      alias,
      ...(reference && { reference: await fs.realpath(reference) }),
    };
  }));
}

async function recursiveRoles(dir, registeredPaths) {
  let files;
  try {
    files = await fs.readdir(dir, { withFileTypes: true });
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw uninspectable(dir, error.message);
  }
  const roles = [];
  files.sort((left, right) => left.name.localeCompare(right.name, 'en'));
  for (const file of files) {
    const location = path.join(dir, file.name);
    if (file.isDirectory()) {
      roles.push(...await recursiveRoles(location, registeredPaths));
    } else if (file.isSymbolicLink()) {
      throw uninspectable(location, 'symbolic link in role discovery directory');
    } else if (file.name.endsWith('.toml') && !registeredPaths.has(location)) {
      roles.push({ name: readRoleName(await readToml(location), location), source: 'auto-discovery', path: location });
    }
  }
  return roles;
}

export async function inspectProjectRoleInventory(projectRoot, desiredIds, ownedPaths) {
  const registered = await projectRegistrations(path.join(projectRoot, '.codex', 'config.toml'));
  for (const { reference, path: config } of registered) {
    if (reference && ownedPaths.has(reference)) {
      throw new Error(`role collision at ${reference}: owned role is also registered by ${config}`);
    }
  }
  const registeredPaths = new Set(registered.map((role) => role.reference).filter(Boolean));
  const roles = await recursiveRoles(path.join(projectRoot, '.codex', 'agents'), registeredPaths);
  const all = [...roles, ...registered];
  const byName = new Map();
  for (const role of all) {
    const previous = byName.get(role.name);
    const location = role.reference ?? role.path;
    if (previous) {
      throw new Error(`role collision for "${role.name}" at ${location} and ${previous.reference ?? previous.path}`);
    }
    byName.set(role.name, role);
    if (desiredIds.has(role.name) && !(role.source === 'auto-discovery' && ownedPaths.has(role.path))) {
      throw new Error(`role collision for "${role.name}" at ${location}`);
    }
  }
  return { projectStatus: 'clear', effectiveStatus: 'unverified', candidates: all };
}
