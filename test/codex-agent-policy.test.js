import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { test } from 'node:test';
import YAML from 'yaml';
import { prepareCodex } from '../src/prepare.js';
import { runDoctor, formatDoctor } from '../src/doctor.js';
import { setupProject } from '../src/setup.js';
import { readManifest } from '../src/manifest.js';
import { agentPolicyOutputRoot } from '../src/agent-policy-output.js';

const exec = promisify(execFile);
const cli = path.resolve('src/cli.js');
async function fixture(t, agents = { runtime: 'codex' }) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'bakeflow-policy-integration-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const manifest = { version: 1, registry: { type: 'local', path: '.' }, skills: {}, context: {}, ...(agents ? { agents } : {}) };
  await fs.writeFile(path.join(root, 'engineering.yaml'), YAML.stringify(manifest));
  return { root, manifest };
}
const exists = (p) => fs.access(p).then(() => true, () => false);

test('CP-01 manifest rejects invalid profiles and unknown agent settings', async (t) => {
  const { root, manifest } = await fixture(t, { profile: 'cheap' });
  await assert.rejects(readManifest(root));
  manifest.agents = { profile: 'middle', hidden: true };
  await fs.writeFile(path.join(root, 'engineering.yaml'), YAML.stringify(manifest));
  await assert.rejects(readManifest(root));
});

test('CP-09/10 public prepare generates deterministic artifacts without installing policy', async (t) => {
  const { root, manifest } = await fixture(t);
  await prepareCodex(root, manifest, { installSkills: true });
  const output = agentPolicyOutputRoot(root);
  const roles = await fs.readdir(path.join(output, 'agents'));
  assert.equal(roles.length, 10);
  assert.equal(await exists(path.join(root, '.engineering/agent-policy-install.json')), false);
  assert.equal(await exists(path.join(root, '.codex/agents')), false);
  const before = await fs.readFile(path.join(output, 'effective-policy.json'), 'utf8');
  await prepareCodex(root, manifest);
  assert.equal(await fs.readFile(path.join(output, 'effective-policy.json'), 'utf8'), before);
  const doctor = await runDoctor(root);
  assert.equal(doctor.checks.some((x) => x.status === 'fail'), false);
  assert.equal(doctor.checks.find((x) => x.code === 'desired-current')?.status, 'pass');
});

test('CP-09 install flag, namespace switch and disable preserve protected bytes', async (t) => {
  const { root, manifest } = await fixture(t);
  const protectedFiles = { 'AGENTS.md': '# Existing user instructions\r\nNo final newline', '.codex/config.toml': 'model = "unchanged"\n', '.codex/skills/keep/SKILL.md': 'keep\n', '.omx/keep.json': '{"keep":true}', '.codex/agents/nested/user.toml': 'name = "user_role"\ndescription = "existing"\ndeveloper_instructions = "keep"\n' };
  for (const [name, content] of Object.entries(protectedFiles)) {
    await fs.mkdir(path.dirname(path.join(root, name)), { recursive: true });
    await fs.writeFile(path.join(root, name), content);
  }
  await prepareCodex(root, manifest, { installAgentPolicy: true });
  let agentText = await fs.readFile(path.join(root, 'AGENTS.md'), 'utf8');
  assert.ok(agentText.startsWith(protectedFiles['AGENTS.md']));
  const oldRoles = (await fs.readdir(path.join(root, '.codex/agents'))).filter((x) => x.endsWith('.toml'));
  assert.equal(oldRoles.length, 10);
  manifest.agents.namespace = 'other';
  manifest.agents.profile = 'low';
  await prepareCodex(root, manifest, { installAgentPolicy: true });
  for (const role of oldRoles) assert.equal(await exists(path.join(root, '.codex/agents', role)), false);
  delete manifest.agents;
  await fs.writeFile(path.join(root, 'engineering.yaml'), YAML.stringify(manifest));
  await prepareCodex(root, manifest);
  assert.ok((await runDoctor(root)).checks.some((x) => /installed-but-disabled/.test(x.code || x.message)));
  await prepareCodex(root, manifest, { installAgentPolicy: true });
  for (const [name, content] of Object.entries(protectedFiles)) assert.equal(await fs.readFile(path.join(root, name), 'utf8'), content, name);
  const state = JSON.parse(await fs.readFile(path.join(root, '.engineering/agent-policy-install.json')));
  assert.equal(state.status, 'disabled');
  assert.equal((await runDoctor(root)).checks.some((x) => x.status === 'fail'), false);
});

test('CP-12 static doctor detects stale artifacts and never trusts editable QA', async (t) => {
  const { root, manifest } = await fixture(t);
  await prepareCodex(root, manifest);
  const output = agentPolicyOutputRoot(root);
  await fs.writeFile(path.join(output, 'qa-report.json'), '{"runtime":"verified","allPassed":true}');
  let result = await runDoctor(root);
  assert.equal(result.checks.find((x) => x.code === 'qa-present')?.status, 'info');
  assert.match(formatDoctor(result), /\[INFO\].*present only/);
  await fs.appendFile(path.join(output, 'config-snippet.toml'), '# stale');
  result = await runDoctor(root);
  assert.equal(result.checks.find((x) => x.code === 'desired-stale')?.status, 'fail');
});

test('CLI exposes explicit agent install; rejected Claude target has zero setup effects', async (t) => {
  const { root } = await fixture(t);
  await exec(process.execPath, [cli, 'prepare', 'codex', '--project', root]);
  assert.equal(await exists(path.join(root, '.codex/agents')), false);
  await exec(process.execPath, [cli, 'prepare', 'codex', '--install-agent-policy', '--project', root]);
  assert.equal((await fs.readdir(path.join(root, '.codex/agents'))).length, 10);
  const empty = path.join(root, 'empty');
  await fs.mkdir(empty);
  await assert.rejects(setupProject(empty, { codex: false, claude: true, installAgentPolicy: true }), /requires the codex/);
  assert.deepEqual(await fs.readdir(empty), []);
});

test('generated output refuses symlink escape without touching external files', async (t) => {
  const { root, manifest } = await fixture(t);
  const external = path.join(root, 'external');
  await fs.mkdir(external);
  await fs.mkdir(path.join(root, '.engineering/generated/codex'), { recursive: true });
  await fs.symlink(external, agentPolicyOutputRoot(root));
  await assert.rejects(prepareCodex(root, manifest), /symlink/);
  assert.deepEqual(await fs.readdir(external), []);
});

test('invalid desired policy retains installed-stale and outstanding lock diagnostics', async (t) => {
  const { root, manifest } = await fixture(t);
  await prepareCodex(root, manifest, { installAgentPolicy: true });
  manifest.agents.model_policy = './missing.yaml';
  await fs.writeFile(path.join(root, 'engineering.yaml'), YAML.stringify(manifest));
  await fs.writeFile(path.join(root, '.engineering/agent-policy-install.lock'), '{}');
  let result = await runDoctor(root);
  for (const code of ['policy-invalid', 'installed-stale', 'install-locked']) assert.ok(result.checks.some((x) => x.code === code), code);
  manifest.agents.profile = 'invalid';
  await fs.writeFile(path.join(root, 'engineering.yaml'), YAML.stringify(manifest));
  result = await runDoctor(root);
  assert.ok(result.checks.some((x) => x.name === 'Manifest' && x.status === 'fail'));
  for (const code of ['installed-stale', 'install-locked']) assert.ok(result.checks.some((x) => x.code === code), code);
});

test('inventory publication preserves hardlinked protected files and rejects a symlink before install', async (t) => {
  const { root, manifest } = await fixture(t);
  await prepareCodex(root, manifest);
  await fs.mkdir(path.join(root, '.codex'), { recursive: true });
  const config = path.join(root, '.codex/config.toml');
  const inventory = path.join(agentPolicyOutputRoot(root), 'role-inventory.json');
  await fs.writeFile(config, 'model = "protected"\n');
  await fs.link(config, inventory);
  await prepareCodex(root, manifest, { installAgentPolicy: true });
  assert.equal(await fs.readFile(config, 'utf8'), 'model = "protected"\n');
  const report = JSON.parse(await fs.readFile(inventory, 'utf8'));
  assert.equal(typeof report.policyDigest, 'string');
  const state = await fs.readFile(path.join(root, '.engineering/agent-policy-install.json'), 'utf8');
  await fs.unlink(inventory);
  await fs.symlink(config, inventory);
  manifest.agents.profile = 'low';
  await assert.rejects(prepareCodex(root, manifest, { installAgentPolicy: true }), /symlink/);
  assert.equal(await fs.readFile(path.join(root, '.engineering/agent-policy-install.json'), 'utf8'), state);
});

test('AC-1/2 mode defaults to native and external supplies advice without native controls', async (t) => {
  const { root, manifest } = await fixture(t);
  const output = agentPolicyOutputRoot(root);
  const read = (file) => fs.readFile(path.join(output, file), 'utf8');
  await prepareCodex(root, manifest);
  const before = await read('effective-policy.json');
  manifest.agents.mode = 'native';
  await prepareCodex(root, manifest);
  assert.equal(await read('effective-policy.json'), before);
  manifest.agents.mode = 'auto';
  await fs.writeFile(path.join(root, 'engineering.yaml'), YAML.stringify(manifest));
  await assert.rejects(readManifest(root));
  manifest.agents.mode = 'external';
  await prepareCodex(root, manifest);
  const policy = JSON.parse(await read('effective-policy.json'));
  assert.equal(policy.mode, 'external');
  assert.deepEqual(policy.functions, JSON.parse(before).functions);
  assert.deepEqual(await fs.readdir(path.join(output, 'agents')), []);
  assert.deepEqual(JSON.parse(await read('launch-args.json')), []);
  assert.doesNotMatch(await read('config-snippet.toml'), /\[agents\]/);
  assert.doesNotMatch(await read('app-instructions.md'), /Activate|open 3/);
  const leader = await read('leader-instructions.md');
  assert.match(leader, /independent review/);
  assert.match(leader, /explicit user approval/);
  assert.match(leader, /team-wide.*3.*1/);
  assert.match(leader, /Reuse/);
  assert.doesNotMatch(leader, /Delegate bounded|Primary agent coordination/);
});

test('AC-3 external block survives reinstall and switches both ways without owning host roles', async (t) => {
  const { root, manifest } = await fixture(t);
  const install = async (mode) => {
    manifest.agents.mode = mode;
    await fs.writeFile(path.join(root, 'engineering.yaml'), YAML.stringify(manifest));
    await prepareCodex(root, manifest, { installAgentPolicy: true });
    assert.deepEqual((await runDoctor(root)).checks.filter(x => x.status === 'fail'), []);
  };
  await install('external');
  assert.equal(await exists(path.join(root, '.codex/agents')), false);
  await install('native');
  const roles = path.join(root, '.codex/agents');
  assert.equal((await fs.readdir(roles)).length, 10);
  const host = 'name = "executor"\ndescription = "host"\ndeveloper_instructions = "keep"\n';
  await fs.writeFile(path.join(roles, 'executor.toml'), host);
  await install('external');
  await install('external');
  assert.deepEqual(await fs.readdir(roles), ['executor.toml']);
  assert.equal(await fs.readFile(path.join(roles, 'executor.toml'), 'utf8'), host);
  assert.match(await fs.readFile(path.join(root, 'AGENTS.md'), 'utf8'), /External coordination/);
});
