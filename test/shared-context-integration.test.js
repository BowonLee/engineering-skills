import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { prepareCodex } from '../src/prepare.js';
import { prepareClaude } from '../src/claude.js';
import { checkSharedContexts } from '../src/context-output.js';
import { setupProject } from '../src/setup.js';
import { buildSharedContext } from '../src/shared-context.js';

async function fixture(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'bakeflow-shared-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  await fs.mkdir(path.join(root, 'docs/design'), { recursive: true });
  await fs.writeFile(path.join(root, 'docs/design/architecture.md'), '# Approved architecture\n');
  const manifest = { version: 1, registry: { type: 'local', path: '.' }, skills: {}, context: { architecture: './docs/design' } };
  return { root, manifest };
}
const read = (root, name) => fs.readFile(path.join(root, name));
const meta = async (root, adapter) => JSON.parse(await read(root, `.engineering/generated/${adapter}-context.snapshot.json`));
const both = async (root, manifest) => { await prepareCodex(root, manifest, { installSkills: true }); await prepareClaude(root, manifest); };
const codes = (checks) => checks.map((x) => x.code);

test('SC-01 both adapters share references/rules/digest and install explicit context entrypoints', async (t) => {
  const { root, manifest } = await fixture(t);
  await both(root, manifest);
  const shared = await buildSharedContext(root, manifest);
  const a = await meta(root, 'codex'), b = await meta(root, 'claude');
  assert.equal(a.sourceDigest, b.sourceDigest);
  assert.deepEqual(a.sourceSnapshot, b.sourceSnapshot);
  for (const name of ['context.md', 'claude-context.md']) assert.ok((await read(root, `.engineering/generated/${name}`)).toString().includes(shared.section));
  assert.match((await read(root, 'AGENTS.md')).toString(), /read `.engineering\/generated\/context.md`/);
  assert.match((await read(root, '.claude/CLAUDE.md')).toString(), /read `.engineering\/generated\/claude-context.md`/);
  const checks = await checkSharedContexts(root, manifest);
  assert.equal(checks.filter((x) => x.code === 'context-current').length, 2);
  assert.equal(checks.some((x) => x.status === 'fail'), false);
});

test('SC-02/03 source edits stale both; preparing one leaves the other stale and divergent', async (t) => {
  const { root, manifest } = await fixture(t);
  await both(root, manifest);
  await fs.appendFile(path.join(root, 'docs/design/architecture.md'), 'Change accepted.\n');
  assert.equal((await checkSharedContexts(root, manifest)).filter((x) => x.code === 'context-stale').length, 2);
  await prepareCodex(root, manifest);
  let checks = await checkSharedContexts(root, manifest);
  assert.equal(checks.filter((x) => x.code === 'context-stale').length, 1);
  assert.ok(codes(checks).includes('context-adapters-diverged'));
  await prepareClaude(root, manifest);
  checks = await checkSharedContexts(root, manifest);
  assert.equal(checks.filter((x) => x.code === 'context-current').length, 2);
  await fs.writeFile(path.join(root, 'docs/design/adr.md'), 'new decision');
  assert.ok(codes(await checkSharedContexts(root, manifest)).includes('context-stale'));
  await both(root, manifest);
  await fs.unlink(path.join(root, 'docs/design/adr.md'));
  assert.ok(codes(await checkSharedContexts(root, manifest)).includes('context-stale'));
});

test('SC-05 user bytes, suffix and separate managed sections survive repeated installation', async (t) => {
  const { root, manifest } = await fixture(t);
  const prefix = Buffer.from([255, 13, 10, ...Buffer.from('<!-- OMX:RUNTIME:START -->\r\nkeep\r\n<!-- OMX:RUNTIME:END -->\r\n')]);
  await fs.writeFile(path.join(root, 'AGENTS.md'), prefix);
  await fs.mkdir(path.join(root, '.claude'));
  await fs.writeFile(path.join(root, '.claude/CLAUDE.md'), prefix);
  await both(root, manifest);
  for (const file of ['AGENTS.md', '.claude/CLAUDE.md']) await fs.appendFile(path.join(root, file), '\r\nuser suffix');
  const before = await Promise.all(['AGENTS.md', '.claude/CLAUDE.md'].map((f) => read(root, f)));
  await both(root, manifest);
  for (const [index, file] of ['AGENTS.md', '.claude/CLAUDE.md'].entries()) {
    const after = await read(root, file);
    assert.deepEqual(after, before[index]);
    assert.deepEqual(after.subarray(0, prefix.length), prefix);
  }
});

test('SC-05 workflow added after initial installation still gets one legacy directive', async (t) => {
  const { root, manifest } = await fixture(t);
  await prepareCodex(root, manifest, { installSkills: true });
  await fs.writeFile(path.join(root, 'docs/development-workflow.md'), 'workflow');
  await prepareCodex(root, manifest, { installSkills: true });
  await prepareCodex(root, manifest, { installSkills: true });
  assert.equal((await read(root, 'AGENTS.md')).toString().split('docs/development-workflow.md').length, 2);
});

test('SC-06 legacy, tampered, missing and incomplete artifacts never count as current', async (t) => {
  const { root, manifest } = await fixture(t);
  await prepareCodex(root, manifest);
  const artifact = '.engineering/generated/context.md';
  await fs.appendFile(path.join(root, artifact), 'tampered');
  assert.ok(codes(await checkSharedContexts(root, manifest)).includes('context-artifact-modified'));
  await prepareCodex(root, manifest);
  await fs.unlink(path.join(root, '.engineering/generated/codex-context.snapshot.json'));
  assert.ok(codes(await checkSharedContexts(root, manifest)).includes('context-snapshot-missing'));
  await prepareCodex(root, manifest);
  await fs.unlink(path.join(root, artifact));
  assert.ok(codes(await checkSharedContexts(root, manifest)).includes('context-artifact-missing'));
  manifest.context.missing = './missing';
  await prepareCodex(root, manifest);
  const checks = await checkSharedContexts(root, manifest);
  assert.ok(codes(checks).includes('context-unverified'));
  assert.equal(codes(checks).includes('context-current'), false);
});

test('SC-06 malformed/duplicate/overlapping markers fail before generating or installing files', async (t) => {
  for (const text of [
    '<!-- BAKEFLOW:CODEX-CONTEXT -->',
    '<!-- BAKEFLOW:CODEX-CONTEXT:START -->\n',
    '<!-- BAKEFLOW:CODEX-CONTEXT:START -->\nx\n<!-- BAKEFLOW:CODEX-CONTEXT:END -->\n<!-- BAKEFLOW:CODEX-CONTEXT:END -->',
    '<!-- BAKEFLOW:AGENT-POLICY:START -->\n<!-- BAKEFLOW:CODEX-CONTEXT:START -->\nx\n<!-- BAKEFLOW:CODEX-CONTEXT:END -->\n<!-- BAKEFLOW:AGENT-POLICY:END -->',
  ]) {
    const { root, manifest } = await fixture(t);
    await fs.writeFile(path.join(root, 'AGENTS.md'), text);
    await assert.rejects(prepareCodex(root, manifest, { installSkills: true }), /markers|blocks|marker/);
    assert.equal((await read(root, 'AGENTS.md')).toString(), text);
    await assert.rejects(fs.access(path.join(root, '.engineering/generated/context.md')));
  }
});

test('SC-06 unsafe output and entrypoint symlinks are refused without external mutation', async (t) => {
  for (const relative of ['.engineering', '.engineering/generated/skills', 'AGENTS.md', '.codex/skills']) {
    const { root, manifest } = await fixture(t);
    const external = path.join(root, 'outside');
    await fs.mkdir(external);
    await fs.mkdir(path.dirname(path.join(root, relative)), { recursive: true });
    await fs.symlink(external, path.join(root, relative));
    await assert.rejects(prepareCodex(root, manifest, { installSkills: true }), /Unsafe context path/);
    assert.deepEqual(await fs.readdir(external), []);
  }
});

test('SC-07 generate-only and single-adapter use do not require the other tool', async (t) => {
  const { root, manifest } = await fixture(t);
  await prepareCodex(root, manifest);
  await assert.rejects(fs.access(path.join(root, 'AGENTS.md')));
  await assert.rejects(fs.access(path.join(root, '.claude')));
  const checks = await checkSharedContexts(root, manifest);
  assert.equal(checks.some((x) => x.status === 'fail'), false);
  assert.equal(checks.filter((x) => x.code === 'context-current').length, 1);
});

test('SC-07 broad root context and project alias remain current after both installs', async (t) => {
  const { root, manifest } = await fixture(t);
  manifest.context = { project: '.' };
  const alias = `${root}-alias`;
  await fs.symlink(root, alias);
  t.after(() => fs.unlink(alias));
  await both(alias, manifest);
  assert.equal((await checkSharedContexts(alias, manifest)).filter((x) => x.code === 'context-current').length, 2);
  assert.equal((await checkSharedContexts(root, manifest)).filter((x) => x.code === 'context-current').length, 2);
});

test('SC-08 setup installs handoff template once and preserves a project customization', async (t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'bakeflow-handoff-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const first = await setupProject(root, { codex: true, claude: true });
  assert.equal(first.doctor.checks.some((x) => x.status === 'fail'), false);
  const handoff = path.join(root, 'docs/templates/task-handoff.md');
  assert.match(await fs.readFile(handoff, 'utf8'), /기준 명세|기준과 범위/);
  await fs.writeFile(handoff, 'project handoff rules');
  await setupProject(root, { codex: true, claude: true });
  assert.equal(await fs.readFile(handoff, 'utf8'), 'project handoff rules');
});

test('SC-05 installed entry loss stays visible after a generate-only refresh', async (t) => {
  const { root, manifest } = await fixture(t);
  await prepareCodex(root, manifest, { installSkills: true });
  await fs.unlink(path.join(root, 'AGENTS.md'));
  await prepareCodex(root, manifest);
  assert.ok(codes(await checkSharedContexts(root, manifest)).includes('context-entry-missing'));
});

test('SC-01 selected skill identity cannot diverge from cached metadata in either adapter', async (t) => {
  const { root, manifest } = await fixture(t);
  const env = { ENGINEERING_HOME: path.join(root, 'cache-home') };
  const cache = path.join(env.ENGINEERING_HOME, 'cache/sample/1.0.0');
  await fs.mkdir(cache, { recursive: true });
  await fs.writeFile(path.join(cache, 'SKILL.md'), '# Shared skill\n');
  manifest.skills = { sample: '1.0.0' };
  for (const mismatch of ['name: wrong\nversion: 1.0.0\n', 'name: sample\nversion: 2.0.0\n']) {
    await fs.writeFile(path.join(cache, 'skill.yaml'), mismatch);
    for (const prepare of [prepareCodex, prepareClaude]) await assert.rejects(prepare(root, manifest, { env }), /Cached skill metadata does not match/);
  }
  await fs.writeFile(path.join(cache, 'skill.yaml'), 'name: sample\nversion: 1.0.0\n');
  await prepareCodex(root, manifest, { env, installSkills: true });
  await prepareClaude(root, manifest, { env });
  assert.equal((await meta(root, 'codex')).sourceDigest, (await meta(root, 'claude')).sourceDigest);
  manifest.skills.sample = '2.0.0';
  assert.equal((await checkSharedContexts(root, manifest)).filter((x) => x.code === 'context-stale').length, 2);
});

test('SC-06 corrupt sidecars and dangling generated files fail static verification', async (t) => {
  const { root, manifest } = await fixture(t);
  await both(root, manifest);
  const file = path.join(root, '.engineering/generated/codex-context.snapshot.json');
  const record = await meta(root, 'codex');
  record.entryExpected = 'false';
  await fs.writeFile(file, JSON.stringify(record));
  assert.ok(codes(await checkSharedContexts(root, manifest)).includes('context-invalid'));
  await prepareCodex(root, manifest, { installSkills: true });
  const artifact = path.join(root, '.engineering/generated/context.md');
  await fs.unlink(artifact);
  await fs.symlink(path.join(root, 'missing'), artifact);
  const checks = await checkSharedContexts(root, manifest);
  assert.ok(checks.some((x) => x.code === 'context-invalid' && x.message.includes('codex')));
  assert.equal(checks.some((x) => x.code === 'context-current' && x.message.includes('codex')), false);
});
