import { createHash, randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { inspectProjectRoleInventory, readRoleName } from './agent-role-inventory.js';

const STATE = '.engineering/agent-policy-install.json';
const JOURNAL = '.engineering/agent-policy-install.journal.json';
const LOCK = '.engineering/agent-policy-install.lock';
const AGENTS = 'AGENTS.md';
const ROLES = '.codex/agents';
const rolePrefix = `${ROLES}/`;
const startMarker = '<!-- BAKEFLOW:AGENT-POLICY:START -->';
const endMarker = '<!-- BAKEFLOW:AGENT-POLICY:END -->';
const namespacePattern = /^[a-z][a-z0-9_]{0,31}$/;
const rolePattern = /^[a-z][a-z0-9_]{0,95}$/;
const digestPattern = /^[a-f0-9]{64}$/;
const transactionPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const journalTempPattern = /^\.agent-policy-install\.journal\.json\.bakeflow-[a-f0-9-]+\.new$/;

function hash(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

function jsonBytes(value) {
  return Buffer.from(`${JSON.stringify(value, null, 2)}\n`);
}

function fail(file, detail) {
  return new Error(`${file}: ${detail}`);
}

function plainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function matchesPattern(value, pattern) {
  return typeof value === 'string' && pattern.test(value);
}

function validRole(relative, namespace) {
  if (!relative.startsWith(rolePrefix) || !relative.endsWith('.toml')) return false;
  const id = relative.slice(rolePrefix.length, -5);
  return rolePattern.test(id) && id.startsWith(`${namespace}_`) &&
    /^[a-z][a-z0-9_]*_[a-z][a-z0-9_]*$/.test(id.slice(namespace.length + 1));
}

async function lstat(file) {
  try {
    return await fs.lstat(file);
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

async function checkedDirectory(root, relative) {
  let dir = root;
  for (const segment of relative.split('/')) {
    if (segment === '.') continue;
    dir = path.join(dir, segment);
    const stat = await lstat(dir);
    if (!stat) return false;
    if (!stat.isDirectory()) throw fail(dir, 'expected a directory without symbolic links');
  }
  return true;
}

async function snapshot(root, relative) {
  if (!await checkedDirectory(root, path.posix.dirname(relative))) return null;
  const file = path.join(root, relative);
  const stat = await lstat(file);
  if (!stat) return null;
  if (!stat.isFile()) throw fail(file, 'expected a regular file without symbolic links');
  const handle = await fs.open(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const opened = await handle.stat();
    if (!opened.isFile() || opened.ino !== stat.ino || opened.dev !== stat.dev) {
      throw fail(file, 'file changed during inspection');
    }
    const bytes = await handle.readFile();
    return { bytes, sha256: hash(bytes), mode: opened.mode & 0o777 };
  } finally {
    await handle.close();
  }
}

function signature(file) {
  return file ? { sha256: file.sha256, mode: file.mode } : null;
}

function matches(file, expected) {
  return isDeepStrictEqual(signature(file), expected);
}

function parseJSON(file, name) {
  try {
    return JSON.parse(file.bytes.toString());
  } catch {
    throw fail(name, 'invalid JSON');
  }
}

function verifyState(state, name) {
  if (!plainObject(state) || state.schemaVersion !== 1 || state.runtime !== 'codex' ||
      !matchesPattern(state.transactionId, transactionPattern)) {
    throw fail(name, 'invalid install ownership state');
  }
  const commonFields = ['schemaVersion', 'runtime', 'status', 'transactionId'];
  if (state.status === 'disabled') {
    const fields = [...commonFields, 'previousDigest'];
    if (Object.keys(state).some((key) => !fields.includes(key)) ||
        (state.previousDigest !== null && !matchesPattern(state.previousDigest, digestPattern))) {
      throw fail(name, 'invalid disabled tombstone');
    }
    return state;
  }
  const fields = [...commonFields, 'mode', 'namespace', 'policyDigest', 'modelPolicyDigest', 'installedPaths', 'managedBlock'];
  if (state.status !== 'installed' || Object.keys(state).some((key) => !fields.includes(key)) ||
      !matchesPattern(state.namespace, namespacePattern) ||
      !matchesPattern(state.policyDigest, digestPattern) || !matchesPattern(state.modelPolicyDigest, digestPattern) ||
      !plainObject(state.installedPaths) || (state.mode === 'external'
        ? Object.keys(state.installedPaths).length !== 0
        : state.mode !== undefined || !Object.keys(state.installedPaths).length) ||
      !plainObject(state.managedBlock) || state.managedBlock.version !== 1 ||
      !matchesPattern(state.managedBlock.sha256, digestPattern) ||
      typeof state.managedBlock.leadingNewline !== 'boolean' || typeof state.managedBlock.createdFile !== 'boolean' ||
      (state.managedBlock.createdFile && state.managedBlock.leadingNewline)) {
    throw fail(name, 'invalid installed ownership state');
  }
  for (const [relative, digest] of Object.entries(state.installedPaths)) {
    if (!validRole(relative, state.namespace) || !matchesPattern(digest, digestPattern)) {
      throw fail(name, `invalid owned role path or digest: ${relative}`);
    }
  }
  return state;
}

function ownership(file, name = STATE) {
  return file ? verifyState(parseJSON(file, name), name) : null;
}

function managedBlock(file) {
  const source = file?.bytes.toString('latin1') ?? '';
  const markers = [...source.matchAll(/<!--\s*BAKEFLOW:AGENT-POLICY[^>\r\n]*/g)];
  if (markers.length === 0) return null;

  const start = source.indexOf(startMarker);
  const end = source.indexOf(endMarker);
  const onLine = (index, marker) => index >= 0 &&
    (index === 0 || source[index - 1] === '\n') &&
    source[index + marker.length] === '\n';
  if (markers.length !== 2 || !onLine(start, startMarker) || !onLine(end, endMarker) || start >= end) {
    throw fail(AGENTS, 'invalid or ambiguous Bakeflow managed block markers');
  }
  return { start, end: end + endMarker.length + 1 };
}

function checkBlock(file, state) {
  const block = managedBlock(file);
  const expected = state?.status === 'installed' ? state.managedBlock : null;
  if (!block && !expected) return null;
  if (!block || !expected) throw fail(AGENTS, 'missing managed block or install ownership');
  if (expected.leadingNewline) {
    if (block.start === 0) throw fail(AGENTS, 'managed block separator is missing');
    block.start -= 1;
  }
  if (hash(file.bytes.subarray(block.start, block.end)) !== expected.sha256) {
    throw fail(AGENTS, 'managed block was modified');
  }
  return block;
}

function desiredRoles(desired) {
  if (!desired) return new Map();
  if (!matchesPattern(desired.namespace, namespacePattern) || !plainObject(desired.roles) ||
      (desired.mode === 'external' ? Object.keys(desired.roles).length !== 0 : !Object.keys(desired.roles).length) ||
      !matchesPattern(desired.policyDigest, digestPattern) ||
      !matchesPattern(desired.modelPolicyDigest, digestPattern) || typeof desired.leaderInstructions !== 'string') {
    throw new Error('Invalid Codex agent policy installation input');
  }
  const roles = new Map();
  for (const [id, toml] of Object.entries(desired.roles).sort(([left], [right]) => left.localeCompare(right, 'en'))) {
    const relative = `${rolePrefix}${id}.toml`;
    if (!validRole(relative, desired.namespace) || typeof toml !== 'string' || readRoleName(toml, relative) !== id) {
      throw fail(relative, 'invalid desired role path or name');
    }
    roles.set(relative, Buffer.from(toml));
  }
  return roles;
}

async function inspectOwned(root, state) {
  const current = new Map();
  for (const [relative, expected] of Object.entries(state?.installedPaths ?? {})) {
    const file = await snapshot(root, relative);
    if (file?.sha256 !== expected) throw fail(relative, 'owned role is missing or modified');
    current.set(relative, file);
  }
  const agents = await snapshot(root, AGENTS);
  return { current, agents, block: checkBlock(agents, state) };
}

function renderBlock(desired, prior, agents, block) {
  if (!desired && !block) return { bytes: agents?.bytes ?? null };
  const prefix = block ? agents.bytes.subarray(0, block.start) : (agents?.bytes ?? Buffer.alloc(0));
  const suffix = block ? agents.bytes.subarray(block.end) : Buffer.alloc(0);
  if (!desired) {
    const outside = Buffer.concat([prefix, suffix]);
    return { bytes: outside.length || !prior.managedBlock.createdFile ? outside : null };
  }
  const leadingNewline = prior?.managedBlock?.leadingNewline ??
    Boolean(prefix.length && prefix[prefix.length - 1] !== 10);
  const createdFile = prior?.managedBlock?.createdFile ?? !agents;
  const generated = Buffer.from(`${leadingNewline ? '\n' : ''}${startMarker}\n${desired.leaderInstructions.trimEnd()}\n${endMarker}\n`);
  const bytes = Buffer.concat([prefix, generated, suffix]);
  const nextBlock = { version: 1, sha256: hash(generated), leadingNewline, createdFile };
  checkBlock({ bytes }, { status: 'installed', managedBlock: nextBlock });
  return { bytes, nextBlock };
}

function stageNames(relative, id) {
  const stem = path.posix.join(path.posix.dirname(relative), `.${path.posix.basename(relative)}.bakeflow-${id}`);
  return { temp: `${stem}.new`, backup: `${stem}.old` };
}

async function writeExclusive(root, relative, bytes, mode) {
  const file = path.join(root, relative);
  if (!await checkedDirectory(root, path.posix.dirname(relative))) throw fail(file, 'parent directory is missing');
  const handle = await fs.open(file, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, mode);
  const opened = await handle.stat();
  try {
    await handle.chmod(mode);
    await handle.writeFile(bytes);
    await handle.sync();
    await handle.close();
  } catch (error) {
    await handle.close().catch(() => {});
    const present = await lstat(file);
    if (present?.ino === opened.ino && present?.dev === opened.dev) await fs.unlink(file);
    throw error;
  }
}

async function syncDirectory(directory) {
  if (process.platform === 'win32') return;
  const handle = await fs.open(directory, constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW);
  try {
    await handle.sync();
  } catch (error) {
    if (!['EINVAL', 'ENOTSUP', 'EISDIR'].includes(error.code)) throw error;
  } finally {
    await handle.close();
  }
}

async function move(root, from, to) {
  if (!await checkedDirectory(root, path.posix.dirname(to))) throw fail(to, 'transaction directory is missing');
  await fs.rename(path.join(root, from), path.join(root, to));
  await syncDirectory(path.join(root, path.posix.dirname(to)));
}

async function remove(root, relative) {
  if (!await checkedDirectory(root, path.posix.dirname(relative))) throw fail(relative, 'transaction directory is missing');
  await fs.unlink(path.join(root, relative));
  await syncDirectory(path.join(root, path.posix.dirname(relative)));
}

function makeEntry(relative, before, bytes, defaultMode) {
  if ((!before && !bytes) || (before && bytes && before.bytes.equals(bytes))) return null;
  const after = bytes ? { sha256: hash(bytes), mode: before?.mode ?? defaultMode } : null;
  return { plan: { relative, before: signature(before), after }, before, bytes };
}

async function preflight(root, desired, transactionId) {
  const desiredFiles = desiredRoles(desired);
  const stateFile = await snapshot(root, STATE);
  const prior = ownership(stateFile);
  const { current, agents, block } = await inspectOwned(root, prior);
  const mode = 0o666 & ~process.umask();
  const changes = [];
  for (const [relative, after] of desiredFiles) {
    const before = current.get(relative);
    if (!before && await snapshot(root, relative)) throw fail(relative, 'unowned role occupies desired path');
    const change = makeEntry(relative, before, after, mode);
    if (change) changes.push(change);
  }
  for (const [relative, before] of current) {
    if (!desiredFiles.has(relative)) changes.push(makeEntry(relative, before, null, mode));
  }
  await checkedDirectory(root, '.codex');
  const hasRoles = await checkedDirectory(root, ROLES);
  const inventory = desired || prior?.status === 'installed'
    ? await inspectProjectRoleInventory(
      root,
      new Set([...desiredFiles.keys()].map((file) => path.posix.basename(file, '.toml'))),
      new Set([...current.keys()].map((file) => path.join(root, file))),
    )
    : null;

  const rendered = renderBlock(desired, prior, agents, block);
  const agentChange = makeEntry(AGENTS, agents, rendered.bytes, mode);
  if (agentChange) changes.push(agentChange);
  const next = {
    schemaVersion: 1,
    runtime: 'codex',
    transactionId,
    ...(desired ? {
      status: 'installed',
      ...(desired.mode === 'external' ? { mode: 'external' } : {}),
      namespace: desired.namespace,
      policyDigest: desired.policyDigest,
      modelPolicyDigest: desired.modelPolicyDigest,
      installedPaths: Object.fromEntries([...desiredFiles].map(([file, bytes]) => [file, hash(bytes)])),
      managedBlock: rendered.nextBlock,
    } : {
      status: 'disabled',
      previousDigest: prior?.policyDigest ?? prior?.previousDigest ?? null,
    }),
  };
  if (!changes.length && prior && isDeepStrictEqual({ ...next, transactionId: prior.transactionId }, prior)) {
    return { next: prior, inventory };
  }

  changes.push(makeEntry(STATE, stateFile, jsonBytes(next), 0o600));
  const directories = [];
  if (desiredFiles.size && !hasRoles) {
    if (!await checkedDirectory(root, '.codex')) directories.push('.codex');
    directories.push(ROLES);
  }
  const journal = {
    schemaVersion: 1,
    transactionId,
    phase: 'prepared',
    prior,
    next,
    directories,
    changes: changes.map(({ plan }) => plan),
  };
  for (const { plan } of changes) {
    for (const relative of Object.values(stageNames(plan.relative, transactionId))) {
      if (await snapshot(root, relative)) throw fail(relative, 'transaction artifact already exists');
    }
  }
  const journalTemp = stageNames(JOURNAL, transactionId).temp;
  if (await snapshot(root, journalTemp)) throw fail(journalTemp, 'transaction artifact already exists');
  return { journal, changes, next, inventory };
}

function validSignature(value) {
  return value === null || (plainObject(value) && matchesPattern(value.sha256, digestPattern) &&
    Number.isInteger(value.mode) && value.mode >= 0 && value.mode <= 0o777);
}

function validateJournal(journal) {
  if (!plainObject(journal) || journal.schemaVersion !== 1 ||
      !matchesPattern(journal.transactionId, transactionPattern) || !['prepared', 'committed'].includes(journal.phase) ||
      !Array.isArray(journal.directories) || !Array.isArray(journal.changes)) {
    throw fail(JOURNAL, 'invalid transaction journal');
  }
  const prior = journal.prior === null ? null : verifyState(journal.prior, JOURNAL);
  const next = verifyState(journal.next, JOURNAL);
  if (next.transactionId !== journal.transactionId || prior?.transactionId === next.transactionId) {
    throw fail(JOURNAL, 'inconsistent transaction ID');
  }

  const allowedDirectories = [[], [ROLES], ['.codex', ROLES]];
  if (!allowedDirectories.some((entry) => isDeepStrictEqual(entry, journal.directories)) ||
      (journal.directories.length > 0 && ((prior?.status === 'installed' && prior.mode !== 'external') ||
        next.status !== 'installed' || next.mode === 'external'))) {
    throw fail(JOURNAL, 'invalid transaction directories');
  }

  const beforeRoles = prior?.installedPaths ?? {};
  const afterRoles = next.installedPaths ?? {};
  const changedRoles = new Set([...Object.keys(beforeRoles), ...Object.keys(afterRoles)]
    .filter((relative) => beforeRoles[relative] !== afterRoles[relative]));
  const seen = new Set();
  for (const change of journal.changes) {
    if (!plainObject(change) || typeof change.relative !== 'string' ||
        !validSignature(change.before) || !validSignature(change.after) ||
        isDeepStrictEqual(change.before, change.after) || seen.has(change.relative)) {
      throw fail(JOURNAL, 'invalid or duplicate transaction target');
    }
    seen.add(change.relative);
    if (change.relative === STATE) {
      if (Boolean(prior) !== Boolean(change.before) || change.after?.sha256 !== hash(jsonBytes(next))) {
        throw fail(JOURNAL, 'invalid ownership-state transaction target');
      }
    } else if (change.relative !== AGENTS) {
      if (!changedRoles.delete(change.relative) || change.before?.sha256 !== beforeRoles[change.relative] ||
          change.after?.sha256 !== afterRoles[change.relative]) {
        throw fail(JOURNAL, `target is outside the transaction ownership set: ${change.relative}`);
      }
    }
  }
  if (changedRoles.size || journal.changes.at(-1)?.relative !== STATE) {
    throw fail(JOURNAL, 'incomplete transaction ownership set');
  }
  return journal;
}

async function writeJournal(root, journal) {
  const temp = stageNames(JOURNAL, journal.transactionId).temp;
  const bytes = jsonBytes(journal);
  await writeExclusive(root, temp, bytes, 0o600);
  try {
    await move(root, temp, JOURNAL);
  } catch (error) {
    const file = await snapshot(root, temp);
    if (file?.sha256 === hash(bytes)) await remove(root, temp);
    throw error;
  }
}

async function readJournal(root) {
  const file = await snapshot(root, JOURNAL);
  const journal = file ? validateJournal(parseJSON(file, JOURNAL)) : null;
  if (!await checkedDirectory(root, '.engineering')) return journal;
  for (const name of await fs.readdir(path.join(root, '.engineering'))) {
    const relative = `.engineering/${name}`;
    if (journalTempPattern.test(name) && (!journal || relative !== stageNames(JOURNAL, journal.transactionId).temp)) {
      throw fail(relative, 'orphaned transaction journal temporary file');
    }
  }
  return journal;
}

function unmanagedInstructions(file, state) {
  const block = checkBlock(file, state);
  if (!file) return Buffer.alloc(0);
  if (!block) return file.bytes;
  return Buffer.concat([file.bytes.subarray(0, block.start), file.bytes.subarray(block.end)]);
}

async function recoveryPlan(root, journal) {
  const { prior, next } = journal;
  const statePlan = journal.changes.at(-1);
  const stateFile = await snapshot(root, STATE);
  const state = ownership(stateFile);
  const committed = matches(stateFile, statePlan.after) && isDeepStrictEqual(state, next);
  if (!committed && (journal.phase === 'committed' || !matches(stateFile, statePlan.before) ||
      !isDeepStrictEqual(state, prior))) {
    throw fail(STATE, 'ownership state does not identify the interrupted transaction');
  }

  const journalTemp = stageNames(JOURNAL, journal.transactionId).temp;
  const pendingMarker = await snapshot(root, journalTemp);
  if (pendingMarker && (!committed || pendingMarker.sha256 !== hash(jsonBytes({ ...journal, phase: 'committed' })))) {
    throw fail(journalTemp, 'invalid transaction marker staging evidence');
  }

  const staged = [];
  for (const change of journal.changes) {
    const { relative } = change;
    const { temp, backup } = stageNames(relative, journal.transactionId);
    const current = await snapshot(root, relative);
    const oldFile = await snapshot(root, backup);
    const newFile = await snapshot(root, temp);
    if ((oldFile && !matches(oldFile, change.before)) || (newFile && !matches(newFile, change.after))) {
      throw fail(`${backup}, ${temp}`, 'transaction artifact hash or mode mismatch');
    }
    const atBefore = matches(current, change.before);
    const atAfter = matches(current, change.after);
    if ((committed && !atAfter) || (!committed && !atBefore && (!atAfter || (change.before && !oldFile)))) {
      throw fail(relative, 'transaction content does not match recoverable evidence');
    }
    if (relative === AGENTS) {
      const before = atBefore || oldFile || !change.before
        ? unmanagedInstructions(atBefore ? current : oldFile, prior)
        : null;
      const after = atAfter || newFile || !change.after
        ? unmanagedInstructions(atAfter ? current : newFile, next)
        : null;
      if (before && after && !before.equals(after)) {
        throw fail(relative, 'journal would modify bytes outside the managed block');
      }
    }
    staged.push({ change, atBefore, temp, backup, oldFile, newFile });
  }

  const changed = new Set(journal.changes.map(({ relative }) => relative));
  for (const [relative, digest] of Object.entries((committed ? next : prior)?.installedPaths ?? {})) {
    if (!changed.has(relative) && (await snapshot(root, relative))?.sha256 !== digest) {
      throw fail(relative, 'unchanged transaction role is missing or modified');
    }
  }
  if (!changed.has(AGENTS)) {
    const agents = await snapshot(root, AGENTS);
    checkBlock(agents, prior);
    checkBlock(agents, next);
  }
  return { committed, staged, journalTemp, pendingMarker };
}

async function settleJournal(root, journal, checkpoint = () => {}) {
  const { committed, staged, journalTemp, pendingMarker } = await recoveryPlan(root, journal);
  if (!committed) {
    for (const { change, atBefore, backup } of staged.toReversed()) {
      if (atBefore) continue;
      if (change.before) await move(root, backup, change.relative);
      else await remove(root, change.relative);
    }
  } else if (journal.phase !== 'committed') {
    if (pendingMarker) await move(root, journalTemp, JOURNAL);
    else await writeJournal(root, { ...journal, phase: 'committed' });
  }
  for (const { change, temp, backup, oldFile, newFile, atBefore } of staged) {
    if (newFile) {
      await remove(root, temp);
      await checkpoint('after-cleanup-artifact', temp);
    }
    if (oldFile && (committed || atBefore)) {
      await remove(root, backup);
      await checkpoint('after-cleanup-artifact', backup);
    }
    if (change.relative === STATE) await checkpoint('before-journal-cleanup', JOURNAL);
  }
  if (!committed) {
    for (const relative of journal.directories.toReversed()) {
      if (!await checkedDirectory(root, relative)) continue;
      try {
        await fs.rmdir(path.join(root, relative));
      } catch (error) {
        if (error.code !== 'ENOTEMPTY' && error.code !== 'EEXIST') throw error;
      }
    }
  }
  await remove(root, JOURNAL);
}

async function applyTransaction(root, journal, changes, checkpoint) {
  await writeJournal(root, journal);
  await checkpoint('after-journal', JOURNAL);
  for (const relative of journal.directories) {
    await fs.mkdir(path.join(root, relative));
    await syncDirectory(path.join(root, path.posix.dirname(relative)));
  }
  for (const { plan, before, bytes } of changes) {
    const { relative } = plan;
    const { temp, backup } = stageNames(relative, journal.transactionId);
    if (!matches(await snapshot(root, relative), plan.before)) throw fail(relative, 'target changed after preflight');
    if (before) {
      await writeExclusive(root, backup, before.bytes, before.mode);
      await checkpoint('after-backup', relative);
    }
    if (bytes) {
      await writeExclusive(root, temp, bytes, plan.after.mode);
      await checkpoint('after-temp', relative);
    }
    await syncDirectory(path.join(root, path.posix.dirname(relative)));
  }
  for (const { plan } of changes) {
    const { relative } = plan;
    const { temp } = stageNames(relative, journal.transactionId);
    if (!matches(await snapshot(root, relative), plan.before)) throw fail(relative, 'target changed after staging');
    if (plan.after) {
      if (!matches(await snapshot(root, temp), plan.after)) throw fail(temp, 'staged content changed');
      await move(root, temp, relative);
    } else {
      await remove(root, relative);
    }
    await checkpoint(relative === STATE ? 'after-state-commit' : relative === AGENTS ? 'after-agents' : 'after-role', relative);
  }
  const committed = { ...journal, phase: 'committed' };
  await writeJournal(root, committed);
  await checkpoint('after-commit-marker', JOURNAL);
  await settleJournal(root, committed, checkpoint);
}

async function holdLock(root) {
  const filename = path.join(root, LOCK);
  let handle;
  try {
    handle = await fs.open(filename, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600);
  } catch (error) {
    if (error.code === 'EEXIST') throw fail(filename, 'install-locked; inspect the existing lock before removing it');
    throw error;
  }
  const held = await handle.stat();
  async function release() {
    await handle.close();
    const present = await lstat(filename);
    if (present?.ino !== held.ino || present?.dev !== held.dev) throw fail(filename, 'install lock changed');
    await remove(root, LOCK);
  }
  try {
    await handle.writeFile(jsonBytes({ pid: process.pid, startedAt: new Date().toISOString() }));
    await handle.sync();
    return release;
  } catch (error) {
    await release();
    throw error;
  }
}

export async function reconcileAgentPolicy(projectRoot, desired, options = {}) {
  const root = await fs.realpath(projectRoot);
  const transactionId = randomUUID();
  const checkpoint = (point, relative) => options.onCheckpoint?.(point, relative, transactionId);
  let createdEngineering = false;
  if (!await checkedDirectory(root, '.engineering')) {
    try {
      await fs.mkdir(path.join(root, '.engineering'));
      createdEngineering = true;
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
    }
    await checkedDirectory(root, '.engineering');
  }
  const release = await holdLock(root);
  try {
    await checkpoint('after-lock', LOCK);
    const existing = await readJournal(root);
    if (existing) await settleJournal(root, existing);

    const { journal, changes, next, inventory } = await preflight(root, desired, transactionId);
    if (journal) {
      try {
        await applyTransaction(root, journal, changes, checkpoint);
      } catch (error) {
        try {
          const interrupted = await readJournal(root);
          if (interrupted && !(await recoveryPlan(root, interrupted)).committed) {
            await settleJournal(root, interrupted);
          }
        } catch (recoveryError) {
          throw new Error(`${error.message}; recovery requires inspection: ${recoveryError.message}`, { cause: error });
        }
        throw error;
      }
    }
    return { status: next.status, changed: Boolean(journal), inventory };
  } finally {
    await release();
    if (createdEngineering && (await fs.readdir(path.join(root, '.engineering'))).length === 0) {
      await fs.rmdir(path.join(root, '.engineering')).catch((error) => {
        if (!['ENOENT', 'ENOTEMPTY', 'EEXIST'].includes(error.code)) throw error;
      });
    }
  }
}

export async function inspectAgentPolicyInstallation(projectRoot, desired) {
  const root = await fs.realpath(projectRoot);
  const checks = [];
  function check(status, code, message) {
    checks.push({ name: 'Codex agent policy installation', status, code, message: `${code}: ${message}` });
  }
  try {
    if (await checkedDirectory(root, '.engineering') && await lstat(path.join(root, LOCK))) {
      check('fail', 'install-locked', path.join(root, LOCK));
    }
    const journal = await readJournal(root);
    if (journal) {
      const { committed } = await recoveryPlan(root, journal);
      if (!committed) {
        check('fail', 'interrupted-install', path.join(root, JOURNAL));
        return checks;
      }
      check('warn', 'committed-cleanup-pending', path.join(root, JOURNAL));
    }

    const state = ownership(await snapshot(root, STATE));
    if (!state && !desired) return checks;
    const { agents, block } = await inspectOwned(root, state);
    if (state?.status === 'installed') {
      if (desired === null) {
        check('fail', 'installed-but-disabled', 'Run an explicitly authorized agent policy reconcile to remove owned files.');
      } else if (desired) {
        const expected = Object.fromEntries([...desiredRoles(desired)].map(([file, bytes]) => [file, hash(bytes)]));
        const rendered = renderBlock(desired, state, agents, block);
        const current = state.namespace === desired.namespace && state.policyDigest === desired.policyDigest &&
          state.modelPolicyDigest === desired.modelPolicyDigest && isDeepStrictEqual(state.installedPaths, expected) &&
          state.managedBlock.sha256 === rendered.nextBlock.sha256;
        check(current ? 'pass' : 'fail', current ? 'installed-current' : 'installed-stale', path.join(root, STATE));
      } else {
        check('fail', 'installed-stale', 'Current desired agent policy could not be resolved.');
      }
    } else if (desired) {
      check('info', 'not-installed', 'Explicit agent policy installation is optional.');
    } else if (state?.status === 'disabled') {
      check('info', 'disabled-clean', path.join(root, STATE));
    }
  } catch (error) {
    check('fail', 'installation-invalid', error.message);
  }
  return checks;
}
