import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { test } from 'node:test';
import YAML from 'yaml';

const exec = promisify(execFile);
const repo = path.resolve('.');
test('CP-11 actual packed install resolves bundled policy outside source checkout', { timeout: 120000 }, async (t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'bakeflow-policy-packed-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const cache = path.join(root, 'npm-cache');
  const pack = async (cwd) => JSON.parse((await exec('npm', ['pack', '--json', '--ignore-scripts', '--cache', cache, '--pack-destination', root], { cwd })).stdout)[0];
  const packed = await pack(repo);
  const names = new Set(packed.files.map((file) => file.path));
  for (const expected of ['policies/agent-policy.yaml', 'policies/model-policies/codex-default-2026-12-12.yaml', 'policies/fixtures/codex-rust-v0.147.0.json', 'docs/templates/agent-policy-qa.md', 'docs/blueprints/templates/task-handoff.md', 'src/shared-context.js', 'src/context-output.js']) assert.ok(names.has(expected), expected);
  assert.equal([...names].some((name) => name.startsWith('.omx/') || name.startsWith('.engineering/')), false);
  const installRoot = path.join(root, 'install');
  await fs.mkdir(installRoot);
  const lock = JSON.parse(await fs.readFile(path.join(repo, 'package-lock.json'), 'utf8'));
  const overrides = {};
  // Seed the isolated install from the already-installed, lockfile-checked dependencies.
  // This exercises the actual package without network or a writable global npm cache.
  for (const name of ['yaml', 'zod']) {
    const dependency = await pack(path.join(repo, 'node_modules', name));
    assert.equal(dependency.version, lock.packages[`node_modules/${name}`].version);
    overrides[name] = `file:${path.join(root, dependency.filename)}`;
  }
  await fs.writeFile(path.join(installRoot, 'package.json'), JSON.stringify({ private: true, overrides }));
  await exec('npm', ['install', '--cache', cache, '--offline', '--ignore-scripts', '--no-audit', '--no-fund', path.join(root, packed.filename)], { cwd: installRoot });
  const packageRoot = path.join(installRoot, 'node_modules/@bakerleebb/bakeflow');
  const project = path.join(root, 'project');
  await fs.mkdir(project);
  const manifest = { version: 1, registry: { type: 'local', path: '.' }, skills: {}, agents: { runtime: 'codex' } };
  const writeManifest = () => fs.writeFile(path.join(project, 'engineering.yaml'), YAML.stringify(manifest));
  await writeManifest();
  const args = [path.join(packageRoot, 'src/cli.js'), 'prepare', 'codex', '--project', project];
  await exec(process.execPath, args, { cwd: project });
  const output = path.join(project, '.engineering/generated/codex/agent-policy');
  assert.equal((await fs.readdir(path.join(output, 'agents'))).length, 10);
  const first = JSON.parse(await fs.readFile(path.join(output, 'metadata.json'), 'utf8'));
  assert.match(JSON.stringify(first), /unverified/);
  await assert.rejects(fs.access(path.join(project, 'AGENTS.md')));
  await exec(process.execPath, [path.join(packageRoot, 'src/cli.js'), 'prepare', 'claude', '--project', project], { cwd: project });
  const codexContext = JSON.parse(await fs.readFile(path.join(project, '.engineering/generated/codex-context.snapshot.json')));
  const claudeContext = JSON.parse(await fs.readFile(path.join(project, '.engineering/generated/claude-context.snapshot.json')));
  assert.equal(codexContext.sourceDigest, claudeContext.sourceDigest);
  const snapshotPath = path.join(packageRoot, 'policies/model-policies/codex-default-2026-12-12.yaml');
  const snapshot = YAML.parse(await fs.readFile(snapshotPath, 'utf8'));
  snapshot.revision = 'explicit-packed-test';
  snapshot.catalog.general.model = 'synthetic-model-replacement';
  await fs.writeFile(path.join(project, 'models.yaml'), YAML.stringify(snapshot));
  manifest.agents.model_policy = './models.yaml';
  await writeManifest();
  await exec(process.execPath, args, { cwd: project });
  const second = JSON.parse(await fs.readFile(path.join(output, 'metadata.json'), 'utf8'));
  assert.notEqual(second.modelPolicyDigest, first.modelPolicyDigest);
  assert.match(await fs.readFile(path.join(output, 'agents/bakeflow_review_general.toml'), 'utf8'), /synthetic-model-replacement/);
  delete manifest.agents.model_policy;
  await writeManifest();
  await fs.unlink(snapshotPath);
  await assert.rejects(exec(process.execPath, args, { cwd: project }), (error) => /packaged codex model policy.*cannot read policy file/s.test(error.stderr));
});
