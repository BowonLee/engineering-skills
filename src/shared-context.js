import { createHash } from 'node:crypto';
import { constants } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';

const projectDocuments = [
  ['docs/README.md', 'Find the relevant project documentation'],
  ['docs/development-workflow.md', 'Follow the project workflow for plans, code changes, and verification'],
  ['docs/document-guide.md', 'Follow the documentation guide when writing project documents'],
  ['docs/korean-writing.md', 'Use the Korean writing standard for Korean documents and reviews'],
  ['docs/templates/task-handoff.md', 'Use the task handoff template when transferring work'],
];

const ignoredProjectPaths = new Set(['.engineering', '.codex', '.claude', '.omx', 'agents.md']);
const ignoredDirectoryNames = new Set(['.git', '.hg', '.svn', 'node_modules']);
const maxEntries = 10_000;
const maxDepth = 64;
const maxFileBytes = 8 * 1024 * 1024;
const maxTotalBytes = 64 * 1024 * 1024;

function compare(left, right) {
  return left < right ? -1 : left > right ? 1 : 0;
}

function sortedEntries(record = {}) {
  return Object.entries(record).sort(([left], [right]) => compare(left, right));
}

function outsideRoot(relative) {
  return path.isAbsolute(relative) || relative === '..' || relative.startsWith(`..${path.sep}`);
}

function inspectDeclaration(inputRoot, root, value) {
  const absolute = path.resolve(inputRoot, value);
  let relative = path.relative(inputRoot, absolute);
  if (path.isAbsolute(value) && outsideRoot(relative)) {
    const canonicalRelative = path.relative(root, absolute);
    if (!outsideRoot(canonicalRelative)) relative = canonicalRelative;
  }
  const portable = relative.split(path.sep).join('/') || '.';
  return {
    relative: portable,
    displayPath: path.isAbsolute(value) ? (path.isAbsolute(relative) ? '<outside project>' : portable) : value,
    valid: Boolean(value) && !value.includes('\0') && !outsideRoot(relative),
  };
}

function ignored(relative) {
  const segments = relative.toLowerCase().split('/');
  return ignoredProjectPaths.has(segments[0]) || segments.some((segment) => ignoredDirectoryNames.has(segment));
}

function failure(status, message) {
  return { status, message };
}

function fromReadError(error) {
  if (error.code === 'ENOENT') return failure('missing', 'Path does not exist.');
  if (error.code === 'ELOOP') return failure('symlink', 'Symbolic links are excluded from the snapshot.');
  return failure('unreadable', 'Path could not be read.');
}

async function inspectPath(root, relative) {
  const segments = relative === '.' ? [] : relative.split('/');
  let absolute = root;
  for (const segment of segments) {
    const parent = await fs.lstat(absolute);
    if (parent.isSymbolicLink()) return failure('symlink', 'An ancestor is a symbolic link.');
    if (!parent.isDirectory()) return failure('unsupported', 'An ancestor is not a directory.');
    absolute = path.join(absolute, segment);
  }
  const stat = await fs.lstat(absolute);
  if (stat.isSymbolicLink()) return failure('symlink', 'Symbolic links are excluded from the snapshot.');
  return { absolute, stat };
}

function sameEntry(left, right) {
  return left.dev === right.dev && left.ino === right.ino && left.size === right.size &&
    left.mtimeMs === right.mtimeMs && left.ctimeMs === right.ctimeMs;
}

async function hashFile(absolute, stat, budget) {
  if (stat.size > maxFileBytes || stat.size > budget.bytes) {
    return failure('limit', 'File exceeds the snapshot byte limit.');
  }

  const handle = await fs.open(absolute, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const opened = await handle.stat();
    if (!opened.isFile() || !sameEntry(stat, opened)) return failure('changed', 'File changed before it could be read.');

    const hash = createHash('sha256');
    const buffer = Buffer.allocUnsafe(Math.min(64 * 1024, stat.size));
    let remaining = stat.size;
    while (remaining > 0) {
      const { bytesRead } = await handle.read(buffer, 0, Math.min(remaining, buffer.length), null);
      if (bytesRead === 0) break;
      remaining -= bytesRead;
      budget.bytes -= bytesRead;
      hash.update(buffer.subarray(0, bytesRead));
    }
    if (remaining !== 0 || !sameEntry(stat, await handle.stat())) {
      return failure('changed', 'File changed while it was being read.');
    }
    return { status: 'file', sha256: hash.digest('hex') };
  } finally {
    await handle.close();
  }
}

async function readDirectory(root, relative, absolute, stat, budget) {
  const names = [];
  let invalidName = false;
  const directory = await fs.opendir(absolute, { encoding: 'buffer' });
  try {
    const before = await inspectPath(root, relative);
    if (!before.stat) return before;
    if (!before.stat.isDirectory() || !sameEntry(stat, before.stat)) {
      return failure('changed', 'Directory changed before it could be read.');
    }
    for (let entry = await directory.read(); entry; entry = await directory.read()) {
      if (budget.entries === 0) return failure('limit', 'Directory exceeds the snapshot entry limit.');
      budget.entries -= 1;
      const name = entry.name.toString('utf8');
      if (Buffer.from(name).equals(entry.name)) names.push(name);
      else invalidName = true;
    }
    if (invalidName) return failure('unsupported', 'Directory contains a filename outside UTF-8.');
    const after = await inspectPath(root, relative);
    if (!after.stat) return after;
    if (!sameEntry(stat, after.stat)) return failure('changed', 'Directory changed while it was being read.');
  } finally {
    await directory.close();
  }
  return { names: names.sort(compare) };
}

function inlineCode(value) {
  const escaped = value.replace(/[\u0000-\u001f\u007f]/g, (character) =>
    `\\u${character.charCodeAt(0).toString(16).padStart(4, '0')}`) || '""';
  const ticks = escaped.match(/`+/g) ?? [];
  const delimiter = '`'.repeat(Math.max(0, ...ticks.map((run) => run.length)) + 1);
  const padded = ticks.length || (escaped.startsWith(' ') && escaped.endsWith(' '));
  return padded ? `${delimiter} ${escaped} ${delimiter}` : `${delimiter}${escaped}${delimiter}`;
}

function renderSection(context, entries, issues) {
  return [
    '## Project Context',
    '',
    'Use this index to find project sources. Open the relevant originals before planning, changing, or reviewing work.',
    'Use the applicable spec and accepted ADRs for requirements and decisions, and the project workflow for completion and verification criteria.',
    'When handing off work, record the spec or ADR revision, scope, completed and remaining work, verification evidence and gaps, and decisions that constrain the next change.',
    '',
    ...projectDocuments.flatMap(([relative, guidance]) => entries.get(relative)?.status === 'file'
      ? [`- ${guidance} in ${inlineCode(relative)}.`]
      : []),
    '',
    '### Declared Context',
    '',
    ...(context.length ? context.map(({ name, path: source }) => `- ${inlineCode(name)} at ${inlineCode(source)}`) : ['No project context paths declared.']),
    ...(issues.length ? [
      '',
      '### Snapshot Gaps',
      '',
      ...issues.map(({ path: source, status, message }) => `- ${inlineCode(source)} (${status}). ${message}`),
    ] : []),
  ].join('\n');
}

export async function buildSharedContext(projectRoot, manifest) {
  const inputRoot = path.resolve(projectRoot);
  const root = await fs.realpath(inputRoot);
  const declarations = sortedEntries(manifest.context)
    .map(([name, value]) => ({ name, ...inspectDeclaration(inputRoot, root, value) }));
  const context = declarations.map(({ name, displayPath }) => ({ name, path: displayPath }));
  const skills = sortedEntries(manifest.skills).map(([name, version]) => ({ name, version }));
  const entries = new Map();
  const issues = [];
  const budget = { bytes: maxTotalBytes, entries: maxEntries };

  function record(relative, { message, ...entry }) {
    entries.set(relative, { path: relative, ...entry });
    if (message) issues.push({ path: relative, status: entry.status, message });
  }

  async function visit(relative, optionalDocument = false) {
    if (entries.has(relative)) return;
    if (relative.split('/').length > maxDepth || entries.size >= maxEntries) {
      record(relative, failure('limit', 'Path exceeds the snapshot depth or entry limit.'));
      return;
    }
    if (ignored(relative)) {
      record(relative, failure('unsupported', 'Generated or dependency paths are excluded from the snapshot.'));
      return;
    }

    try {
      const inspected = await inspectPath(root, relative);
      if (!inspected.stat) {
        record(relative, inspected);
      } else if (inspected.stat.isFile()) {
        record(relative, await hashFile(inspected.absolute, inspected.stat, budget));
      } else if (inspected.stat.isDirectory() && !optionalDocument) {
        const directory = await readDirectory(root, relative, inspected.absolute, inspected.stat, budget);
        if (!directory.names) {
          record(relative, directory);
          return;
        }
        record(relative, { status: 'directory' });
        for (const name of directory.names) {
          const child = relative === '.' ? name : `${relative}/${name}`;
          if (!ignored(child)) await visit(child);
        }
      } else {
        record(relative, failure('unsupported', optionalDocument ? 'Expected a regular project document.' : 'Expected a regular file or directory.'));
      }
    } catch (error) {
      const issue = fromReadError(error);
      if (!optionalDocument || issue.status !== 'missing') record(relative, issue);
    }
  }

  for (const [relative] of projectDocuments) await visit(relative, true);
  for (const { displayPath, relative, valid } of declarations) {
    if (valid) {
      await visit(relative);
    } else if (!entries.has(displayPath)) {
      record(displayPath, failure('unsupported', 'Expected a nonempty path inside the project.'));
    }
  }

  const files = [...entries.values()].sort((left, right) => compare(left.path, right.path));
  issues.sort((left, right) => compare(left.path, right.path));
  const snapshot = { schemaVersion: 1, context, skills, files, complete: issues.length === 0 };
  const digest = createHash('sha256').update(JSON.stringify(snapshot)).digest('hex');
  return { section: renderSection(context, entries, issues), snapshot, digest, issues };
}
