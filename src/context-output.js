import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { buildSharedContext } from './shared-context.js';

const targets = {
  codex: { artifact: 'context.md', entry: 'AGENTS.md', marker: 'CODEX-CONTEXT', skills: '.codex/skills/' },
  claude: { artifact: 'claude-context.md', entry: '.claude/CLAUDE.md', marker: 'CLAUDE', skills: '.claude/skills/' },
};
const generated = '.engineering/generated';
const digest = (value) => createHash('sha256').update(value).digest('hex');
const json = (value) => `${JSON.stringify(value, null, 2)}\n`;

async function stat(file) {
  try { return await fs.lstat(file); } catch (error) { if (error.code === 'ENOENT') return null; throw error; }
}

export async function assertContextPath(root, relative, file = true) {
  const parts = relative.split('/');
  let current = root;
  for (let index = 0; index < parts.length; index++) {
    current = path.join(current, parts[index]);
    const found = await stat(current);
    if (!found) continue;
    const leaf = file && index === parts.length - 1;
    if (found.isSymbolicLink() || !(leaf ? found.isFile() : found.isDirectory())) {
      throw new Error(`Unsafe context path (expected ${leaf ? 'regular file' : 'directory'}): ${relative}`);
    }
  }
}

function markers(adapter) {
  const name = targets[adapter].marker;
  return { start: `<!-- BAKEFLOW:${name}:START -->`, end: `<!-- BAKEFLOW:${name}:END -->` };
}

function blockSpan(bytes, adapter) {
  const text = bytes.toString('latin1');
  const { start, end } = markers(adapter);
  const count = (token) => text.split(token).length - 1;
  const a = text.indexOf(start), b = text.indexOf(end);
  const fragments = text.match(new RegExp(`<!--\\s*BAKEFLOW:${targets[adapter].marker}(?=[:\\s>])`, 'g')) ?? [];
  if (!fragments.length && a < 0 && b < 0) return null;
  const onLine = (at, token) => at >= 0 && (at === 0 || text[at - 1] === '\n') &&
    (at + token.length === text.length || text[at + token.length] === '\n' || text.slice(at + token.length, at + token.length + 2) === '\r\n');
  if (fragments.length !== 2 || count(start) !== 1 || count(end) !== 1 || a >= b || !onLine(a, start) || !onLine(b, end)) {
    throw new Error(`Invalid or duplicate Bakeflow ${adapter} context markers in ${targets[adapter].entry}`);
  }
  const blockEnd = b + end.length;
  const otherMarkers = [...text.matchAll(/<!-- (BAKEFLOW|OMX):([A-Z0-9_-]+):(START|END) -->/g)];
  const opened = new Map();
  for (const match of otherMarkers) {
    if (match[1] === 'BAKEFLOW' && match[2] === targets[adapter].marker) continue;
    const key = `${match[1]}:${match[2]}`;
    if (match[3] === 'START') opened.set(key, match.index);
    else if (opened.has(key)) {
      const left = opened.get(key), right = match.index + match[0].length;
      if (left < blockEnd && right > a) throw new Error(`Overlapping managed context blocks in ${targets[adapter].entry}`);
      opened.delete(key);
    }
    if (match.index > a && match.index < blockEnd) throw new Error(`Nested managed context marker in ${targets[adapter].entry}`);
  }
  return { start: a, end: blockEnd };
}

function entryBody(adapter) {
  const target = targets[adapter];
  const { start, end } = markers(adapter);
  return [start, '# Bakeflow Engineering Context', '',
    `Before changing this project, read \`${generated}/${target.artifact}\`.`,
    'Use the referenced project principles, architecture, accepted decisions, feature specifications, and acceptance criteria as the common design baseline.',
    'The generated index locates source documents; it does not replace them. Report conflicting or stale sources before deciding an affected design change.',
    'When handing work to another tool or agent, record the baseline, decisions, completed work, remaining work, and verification gaps using the handoff template when available; otherwise record these fields in the task result.',
    `Use the project skills in \`${target.skills}\` when the task matches their descriptions.`, '', end].join('\n');
}

export async function preflightContextSkills(projectRoot, adapter, skills, installSkills) {
  const root = await fs.realpath(projectRoot);
  await assertContextPath(root, `${generated}/skills`, false);
  if (installSkills) await assertContextPath(root, targets[adapter].skills.replace(/\/$/, ''), false);
  for (const name of Object.keys(skills)) {
    if (!name || name === '.' || name === '..' || /[/\\\0]/.test(name)) throw new Error(`Skill name must be a single path component: ${name}`);
  }
}

export async function preflightContextOutput(projectRoot, adapter, installEntry = false) {
  const root = await fs.realpath(projectRoot);
  const target = targets[adapter];
  await assertContextPath(root, `${generated}/${target.artifact}`);
  await assertContextPath(root, `${generated}/${adapter}-context.snapshot.json`);
  if (installEntry) {
    await assertContextPath(root, target.entry);
    const bytes = await fs.readFile(path.join(root, target.entry)).catch((error) => { if (error.code === 'ENOENT') return Buffer.alloc(0); throw error; });
    blockSpan(bytes, adapter);
  }
}

async function atomicWrite(root, relative, bytes) {
  await assertContextPath(root, relative);
  const target = path.join(root, relative);
  const mode = (await stat(target))?.mode;
  await fs.mkdir(path.dirname(target), { recursive: true });
  const temp = `${target}.${randomUUID()}.tmp`;
  try {
    await fs.writeFile(temp, bytes, { flag: 'wx', ...(mode === undefined ? {} : { mode: mode & 0o777 }) });
    await fs.rename(temp, target);
  } finally { await fs.rm(temp, { force: true }); }
}

export async function installContextEntry(projectRoot, adapter, { workflow = false } = {}) {
  const root = await fs.realpath(projectRoot);
  const relative = targets[adapter].entry;
  await assertContextPath(root, relative);
  const original = await fs.readFile(path.join(root, relative)).catch((error) => { if (error.code === 'ENOENT') return Buffer.alloc(0); throw error; });
  const span = blockSpan(original, adapter);
  const body = Buffer.from(entryBody(adapter));
  let next;
  if (span) next = Buffer.concat([original.subarray(0, span.start), body, original.subarray(span.end)]);
  else {
    next = Buffer.concat([original, Buffer.from(original.length && original.at(-1) !== 10 ? '\n\n' : ''), body, Buffer.from('\n')]);
  }
  const directive = 'For code changes, follow the project workflow in `docs/development-workflow.md`.';
  if (adapter === 'codex' && workflow && !next.toString('utf8').split(/\r?\n/).includes(directive)) {
    next = Buffer.concat([next, Buffer.from(`${next.length && next.at(-1) !== 10 ? '\n' : ''}${directive}\n`)]);
  }
  if (!next.equals(original)) await atomicWrite(root, relative, next);
  return { path: path.join(projectRoot, relative), status: span ? 'updated' : original.length ? 'appended' : 'created' };
}

export async function writeContextOutput(projectRoot, adapter, text, shared, entryExpected = false) {
  const root = await fs.realpath(projectRoot);
  const target = targets[adapter];
  const prior = await fs.readFile(path.join(root, generated, `${adapter}-context.snapshot.json`), 'utf8').then((text) => { try { return JSON.parse(text); } catch { return null; } }, (error) => { if (error.code === 'ENOENT') return null; throw error; });
  const snapshot = {
    schemaVersion: 1, adapter, entryExpected: Boolean(entryExpected || prior?.entryExpected === true), sourceDigest: shared.digest, sourceSnapshot: shared.snapshot,
    artifactDigest: digest(text),
  };
  await atomicWrite(root, `${generated}/${target.artifact}`, text);
  await atomicWrite(root, `${generated}/${adapter}-context.snapshot.json`, json(snapshot));
  return { contextPath: path.join(projectRoot, generated, target.artifact), snapshotPath: path.join(projectRoot, generated, `${adapter}-context.snapshot.json`), sourceDigest: shared.digest };
}

export async function checkSharedContexts(projectRoot, manifest) {
  const root = await fs.realpath(projectRoot);
  const checks = [];
  const add = (status, code, message) => checks.push({ name: 'Shared design context', status, code, message: `${code}: ${message}` });
  let shared;
  try { shared = await buildSharedContext(projectRoot, manifest); } catch (error) { add('fail', 'context-source-invalid', error.message); return checks; }
  for (const issue of shared.issues) add('warn', 'context-source-incomplete', `${issue.path}: ${issue.status} — ${issue.message}`);
  const seen = new Map();
  for (const [adapter, target] of Object.entries(targets)) {
    const artifact = `${generated}/${target.artifact}`;
    const metadata = `${generated}/${adapter}-context.snapshot.json`;
    try {
      // Check parents before lstat/read so even dangling links cannot masquerade as absent.
      await assertContextPath(root, generated, false);
      const a = await stat(path.join(root, artifact)), m = await stat(path.join(root, metadata));
      if (!a && !m) continue;
      await assertContextPath(root, artifact);
      await assertContextPath(root, metadata);
      if (!a) { add('fail', 'context-artifact-missing', `${adapter}: regenerate context`); continue; }
      if (!m) { add('warn', 'context-snapshot-missing', `${adapter}: legacy context; run bakeflow prepare ${adapter}`); continue; }
      const record = JSON.parse(await fs.readFile(path.join(root, metadata), 'utf8'));
      if (record.schemaVersion !== 1 || record.adapter !== adapter || typeof record.entryExpected !== 'boolean' ||
          (adapter === 'claude' && !record.entryExpected) || !/^[a-f0-9]{64}$/.test(record.sourceDigest ?? '') ||
          digest(JSON.stringify(record.sourceSnapshot)) !== record.sourceDigest || !/^[a-f0-9]{64}$/.test(record.artifactDigest ?? '')) {
        throw new Error(`${adapter}: invalid context snapshot`);
      }
      const body = await fs.readFile(path.join(root, artifact));
      seen.set(adapter, record.sourceDigest);
      if (digest(body) !== record.artifactDigest) add('fail', 'context-artifact-modified', `${adapter}: regenerate context`);
      else if (record.sourceDigest !== shared.digest) add('fail', 'context-stale', `${adapter}: source documents or declared skills changed; run bakeflow prepare ${adapter}`);
      else if (!body.toString('utf8').includes(shared.section)) add('fail', 'context-section-mismatch', `${adapter}: shared instructions differ`);
      else if (!shared.snapshot.complete) add('warn', 'context-unverified', `${adapter}: incomplete source snapshot; not current`);
      else add('pass', 'context-current', `${adapter}: source references and generated content match (static only)`);
      await assertContextPath(root, target.entry);
      const entry = await fs.readFile(path.join(root, target.entry)).catch((error) => { if (error.code === 'ENOENT') return null; throw error; });
      const span = entry ? blockSpan(entry, adapter) : null;
      if (!span) add(record.entryExpected ? 'fail' : 'info', record.entryExpected ? 'context-entry-missing' : 'context-entry-not-installed', `${adapter}: run ${adapter === 'codex' ? 'bakeflow prepare codex --install-skills' : 'bakeflow prepare claude'} to install the context entry`);
      else if (!entry.subarray(span.start, span.end).equals(Buffer.from(entryBody(adapter)))) add('fail', 'context-entry-modified', `${adapter}: context entry differs from the generated guidance`);
    } catch (error) { add('fail', 'context-invalid', `${adapter}: ${error.message}`); }
  }
  if (seen.size === 2 && seen.get('codex') !== seen.get('claude')) add('fail', 'context-adapters-diverged', 'Codex and Claude refer to different source snapshots; regenerate the stale adapter');
  return checks;
}
