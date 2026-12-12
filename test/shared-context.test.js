import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { buildSharedContext } from '../src/shared-context.js';

async function project(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'bakeflow-shared-context-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  return root;
}

async function write(root, relative, content) {
  const target = path.join(root, relative);
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(target, content);
}

test('snapshot and shared section are independent of manifest order and checkout location', async (t) => {
  const first = await project(t);
  const second = await project(t);
  for (const root of [first, second]) {
    await write(root, 'notes/source.md', 'Private document content');
    await write(root, 'docs/specs/system.md', '# System');
    await write(root, 'docs/README.md', '# Documentation');
    await write(root, 'docs/development-workflow.md', '# Workflow');
    await write(root, 'docs/document-guide.md', '# Guide');
    await write(root, 'docs/korean-writing.md', '# Korean standard');
    await write(root, 'docs/templates/task-handoff.md', '# Handoff');
  }

  const firstContext = await buildSharedContext(first, {
    context: { specs: './docs/specs', note: path.join(first, 'notes/source.md') },
    skills: { review: '2.0.0', design: '1.0.0' },
  });
  const secondContext = await buildSharedContext(second, {
    context: { note: path.join(second, 'notes/source.md'), specs: './docs/specs' },
    skills: { design: '1.0.0', review: '2.0.0' },
  });

  assert.deepEqual(firstContext, secondContext);
  assert.equal(firstContext.snapshot.complete, true);
  assert.deepEqual(firstContext.snapshot.context.map(({ name }) => name), ['note', 'specs']);
  assert.deepEqual(firstContext.snapshot.skills.map(({ name }) => name), ['design', 'review']);
  assert.equal(firstContext.digest, createHash('sha256').update(JSON.stringify(firstContext.snapshot)).digest('hex'));
  assert.equal(firstContext.snapshot.files.find(({ path }) => path === 'notes/source.md').sha256,
    createHash('sha256').update('Private document content').digest('hex'));
  assert.match(firstContext.section, /Open the relevant originals/);
  assert.match(firstContext.section, /accepted ADRs/);
  for (const file of ['docs/README.md', 'docs/development-workflow.md', 'docs/document-guide.md', 'docs/korean-writing.md', 'docs/templates/task-handoff.md']) {
    assert.ok(firstContext.section.includes(file));
  }
  const serialized = JSON.stringify(firstContext);
  assert.ok(!serialized.includes('Private document content'));
  assert.ok(!serialized.includes(first));
  assert.ok(!serialized.includes(second));
});

test('file edits, additions, deletions, and context and skill declarations change the digest', async (t) => {
  const root = await project(t);
  const manifest = { context: { specs: 'specs' }, skills: { review: '1.0.0' } };
  await write(root, 'specs/source.md', 'alpha');
  const original = await buildSharedContext(root, manifest);

  await write(root, 'specs/source.md', 'bravo');
  const edited = await buildSharedContext(root, manifest);
  assert.notEqual(edited.digest, original.digest);

  await write(root, 'specs/other.md', 'more');
  const added = await buildSharedContext(root, manifest);
  assert.notEqual(added.digest, edited.digest);
  await fs.rm(path.join(root, 'specs/other.md'));
  assert.equal((await buildSharedContext(root, manifest)).digest, edited.digest);

  await write(root, 'docs/development-workflow.md', 'verify');
  const withWorkflow = await buildSharedContext(root, manifest);
  assert.notEqual(withWorkflow.digest, edited.digest);
  await fs.rm(path.join(root, 'docs/development-workflow.md'));
  assert.equal((await buildSharedContext(root, manifest)).digest, edited.digest);

  const renamed = await buildSharedContext(root, { ...manifest, context: { requirements: 'specs' } });
  const skillChanged = await buildSharedContext(root, { ...manifest, skills: { review: '2.0.0' } });
  assert.notEqual(renamed.digest, edited.digest);
  assert.notEqual(skillChanged.digest, edited.digest);
});

test('a checkout reached through an alias has the same relative and canonical references', async (t) => {
  const workspace = await project(t);
  await write(workspace, 'checkout/docs/source.md', 'project source');
  await fs.symlink('checkout', path.join(workspace, 'alias'), 'dir');
  const canonical = await fs.realpath(path.join(workspace, 'checkout'));
  const alias = path.join(workspace, 'alias');
  const manifest = { context: { docs: 'docs', source: path.join(canonical, 'docs/source.md') } };
  const expected = await buildSharedContext(canonical, manifest);

  assert.deepEqual(await buildSharedContext(alias, manifest), expected);
  assert.deepEqual(await buildSharedContext(alias, { context: { ...manifest.context, source: path.join(alias, 'docs/source.md') } }), expected);
});

test('missing, outside, symlinked, and oversized paths leave an incomplete snapshot', async (t) => {
  const root = await project(t);
  const outside = await project(t);
  await write(root, 'docs/source.md', 'project source');
  await write(outside, 'source.md', 'outside source');
  await fs.symlink('.', path.join(root, 'docs/cycle'), 'dir');
  await fs.symlink(outside, path.join(root, 'outside-dir'), 'dir');
  await fs.symlink(path.join(outside, 'source.md'), path.join(root, 'docs/document-guide.md'), 'file');
  await write(root, 'large.md', '');
  await fs.truncate(path.join(root, 'large.md'), 16 * 1024 * 1024);

  const manifest = {
    context: {
      docs: 'docs',
      missing: 'missing.md',
      outside: path.join(outside, 'source.md'),
      outsideAncestor: 'outside-dir/source.md',
      nonDirectoryAncestor: 'docs/source.md/child',
      large: 'large.md',
    },
  };
  const snapshot = await buildSharedContext(root, manifest);
  assert.equal(snapshot.snapshot.complete, false);
  assert.deepEqual(snapshot.issues.map(({ path, status }) => [path, status]), [
    [path.relative(root, path.join(outside, 'source.md')).split(path.sep).join('/'), 'unsupported'],
    ['docs/cycle', 'symlink'],
    ['docs/document-guide.md', 'symlink'],
    ['docs/source.md/child', 'unsupported'],
    ['large.md', 'limit'],
    ['missing.md', 'missing'],
    ['outside-dir/source.md', 'symlink'],
  ]);
  await write(outside, 'source.md', 'changed outside source');
  assert.equal((await buildSharedContext(root, manifest)).digest, snapshot.digest);
  assert.equal(snapshot.snapshot.files.filter(({ status }) => status === 'file').length, 1);
  assert.match(snapshot.section, /### Snapshot Gaps/);
});

test('runtime outputs and dependency paths never feed a broad snapshot back into itself', async (t) => {
  const root = await project(t);
  const manifest = { context: { project: '.' } };
  await write(root, 'docs/real.md', 'source');
  const before = await buildSharedContext(root, manifest);

  for (const output of [
    '.engineering/generated/context.md', '.engineering/agent-policy-install.json',
    'AGENTS.md', '.claude/CLAUDE.md', '.codex/skills/review/SKILL.md', '.omx/state/example.json',
    'docs/.git/config', 'docs/node_modules/dependency/file.md',
  ]) await write(root, output, 'generated output');

  assert.deepEqual(await buildSharedContext(root, manifest), before);
  const excluded = await buildSharedContext(root, { context: { generated: '.engineering/generated/context.md' } });
  assert.equal(excluded.snapshot.complete, false);
  assert.equal(excluded.issues[0].status, 'unsupported');
});

test('declaration keys and filenames cannot alter snapshot objects or inject Markdown lines', async (t) => {
  const root = await project(t);
  const context = Object.fromEntries([
    ['__proto__', 'docs/__proto__'],
    ['constructor', 'docs/constructor'],
    ['third`\n# Injected heading', 'docs/with`backtick'],
  ]);
  for (const relative of Object.values(context)) await write(root, relative, 'source');
  const skills = Object.fromEntries([['__proto__', '1'], ['constructor', '2']]);
  const output = await buildSharedContext(root, { context, skills });

  assert.equal(output.snapshot.complete, true);
  assert.deepEqual(output.snapshot.context.map(({ name }) => name), Object.keys(context));
  assert.deepEqual(output.snapshot.skills.map(({ name }) => name), Object.keys(skills));
  assert.equal(Object.getPrototypeOf(output.snapshot), Object.prototype);
  assert.deepEqual(output.snapshot, JSON.parse(JSON.stringify(output.snapshot)));
  assert.doesNotMatch(output.section, /^# Injected heading/m);
});

test('unreadable files do not report a complete snapshot', { skip: process.getuid?.() === 0 || process.platform === 'win32' }, async (t) => {
  const root = await project(t);
  await write(root, 'source.md', 'source');
  await fs.chmod(path.join(root, 'source.md'), 0);
  const snapshot = await buildSharedContext(root, { context: { source: 'source.md' } });

  assert.equal(snapshot.snapshot.complete, false);
  assert.deepEqual(snapshot.issues.map(({ path, status }) => [path, status]), [['source.md', 'unreadable']]);
});
