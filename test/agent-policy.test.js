import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import YAML from 'yaml';
import { resolveAgentPolicy } from '../src/agent-policy.js';
import { buildAgentPolicy } from '../src/codex-agent-policy.js';

const profiles = ['low', 'middle', 'high'];
const matrix = {
  'exploration.symbol_lookup': ['economy/lean', 'economy/standard', 'general/standard'],
  'analysis.root_cause': ['general/standard', 'general/thorough', 'deep/thorough'],
  'design.tradeoff': ['general/thorough', 'deep/thorough', 'deep/extended'],
  'implementation.routine_change': ['economy/standard', 'general/standard', 'general/thorough'],
  'implementation.complex_logic': ['general/thorough', 'deep/thorough', 'deep/extended'],
  'testing.scenario_authoring': ['general/standard', 'general/thorough', 'deep/thorough'],
  'review.general': ['general/thorough', 'general/thorough', 'deep/thorough'],
  'review.high_risk': ['general/thorough', 'deep/thorough', 'deep/extended'],
  'visual.ui_validation': ['visual/standard', 'visual/thorough', 'visual/extended'],
  'documentation.structured_edit': ['economy/standard', 'general/standard', 'general/thorough'],
};

async function fixture(t) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'bakeflow-agent-policy-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const root = path.join(directory, 'project');
  await fs.mkdir(root);
  const write = (document) => fs.writeFile(path.join(root, 'agents.yaml'), YAML.stringify(document));
  return { directory, root, write };
}

const newFunction = {
  description: 'Inspect a scoped item',
  guidance: 'Report the relevant observations',
  requiredCapabilities: ['text'],
  profiles: {
    low: { binding: 'economy', preset: 'lean' },
    middle: { binding: 'general', preset: 'standard' },
    high: { binding: 'deep', preset: 'extended' },
  },
};

test('CP-01/02 resolve all 30 logical cells and the three work shapes', async () => {
  assert.equal(await resolveAgentPolicy('.', undefined), null);
  const defaultPolicy = await resolveAgentPolicy('.', {});
  assert.equal(defaultPolicy.profile, 'middle');
  assert.equal(defaultPolicy.namespace, 'bakeflow');
  assert.equal(defaultPolicy.runtime, 'codex');
  for (const invalid of [null, 'cheap', 'Low', 1]) {
    await assert.rejects(resolveAgentPolicy('.', { profile: invalid }), { code: 'schema-invalid' });
  }
  for (const [index, profile] of profiles.entries()) {
    const result = await resolveAgentPolicy('.', { profile });
    assert.deepEqual(result.workShape, { maxChildConcurrency: [1, 3, 6][index], additionalReviewRounds: index });
    assert.equal(result.invariant, defaultPolicy.invariant);
    assert.deepEqual(Object.keys(result.functions).sort(), Object.keys(matrix).sort());
    for (const [key, fn] of Object.entries(result.functions)) {
      assert.equal(`${fn.selection.binding}/${fn.selection.preset}`, matrix[key][index], key);
      assert.equal(fn.maySpawnChildren, false);
      assert.ok(fn.assignment.nativeOptions.reasoningEffort, key);
    }
  }
});

test('CP-05 merges allowed fields and requires complete new functions', async (t) => {
  const { root, write } = await fixture(t);
  await write({
    profiles: { middle: { maxChildConcurrency: 6 }, high: { additionalReviewRounds: 0 } },
    functions: {
      'analysis.root_cause': { description: 'Investigate the failure', profiles: { middle: { preset: 'standard' } } },
      'custom.check-item': newFunction,
    },
  });
  const baseline = await resolveAgentPolicy(root, {});
  const policy = await resolveAgentPolicy(root, { policy: './agents.yaml', namespace: 'project' });
  assert.equal(policy.invariant, baseline.invariant);
  assert.deepEqual(policy.workShape, { maxChildConcurrency: 6, additionalReviewRounds: 1 });
  assert.deepEqual(policy.profiles.high, { maxChildConcurrency: 6, additionalReviewRounds: 0 });
  const updated = policy.functions['analysis.root_cause'];
  assert.equal(updated.description, 'Investigate the failure');
  assert.equal(updated.guidance, baseline.functions['analysis.root_cause'].guidance);
  assert.deepEqual(updated.selection, { binding: 'general', preset: 'standard' });
  assert.deepEqual(updated.profiles.low, baseline.functions['analysis.root_cause'].profiles.low);
  assert.equal(policy.functions['custom.check-item'].roleId, 'project_custom_check_item');
  assert.deepEqual(policy.functions['custom.check-item'].requiredCapabilities, ['text']);
});

test('CP-03/05 rejects deletion, incomplete functions, reserved fields and capability weakening', async (t) => {
  const { root, write } = await fixture(t);
  const declaration = { policy: 'agents.yaml' };
  for (const invalid of [
    { invariant: 'Waive tests' },
    { profiles: { low: { mandatoryReview: false } } },
    { profiles: { low: null } },
    { functions: { 'analysis.root_cause': null } },
    { functions: { 'analysis.root_cause': { guidance: null } } },
    { functions: { 'analysis.root_cause': { maySpawnChildren: true } } },
    { functions: { 'visual.ui_validation': { requiredCapabilities: ['text'] } } },
    { functions: { 'custom.check-item': { description: 'Incomplete' } } },
    { functions: { 'custom.check-item': { ...newFunction, requiredCapabilities: ['text', 'text'] } } },
  ]) {
    await write(invalid);
    await assert.rejects(resolveAgentPolicy(root, declaration), { code: 'schema-invalid' }, JSON.stringify(invalid));
  }
  await fs.writeFile(path.join(root, 'agents.yaml'), 'profiles:\n  low:\n    __proto__: unknown\n');
  await assert.rejects(resolveAgentPolicy(root, declaration), { code: 'schema-invalid' });
});

test('CP-06 rejects invalid grammar, collisions and out-of-range work shapes', async (t) => {
  const { root, write } = await fixture(t);
  for (const namespace of ['a', `a${'0'.repeat(31)}`]) {
    assert.equal((await resolveAgentPolicy(root, { namespace })).namespace, namespace);
  }
  for (const namespace of ['A', '_x', '0x', 'a-b', `a${'0'.repeat(32)}`]) {
    await assert.rejects(resolveAgentPolicy(root, { namespace }), { code: 'schema-invalid' });
  }
  const declaration = { policy: 'agents.yaml' };
  for (const [field, values] of [
    ['maxChildConcurrency', [0, 7, 1.5, '3']],
    ['additionalReviewRounds', [-1, 3, 1.5, '1']],
  ]) {
    for (const value of values) {
      await write({ profiles: { low: { [field]: value } } });
      await assert.rejects(resolveAgentPolicy(root, declaration), { code: 'schema-invalid' });
    }
  }
  for (const invalid of ['foo', 'foo.bar.baz', 'foo.1bar', `${'a'.repeat(33)}.b`]) {
    await write({ functions: { [invalid]: newFunction } });
    await assert.rejects(resolveAgentPolicy(root, declaration), { code: 'schema-invalid' });
  }
  const longKey = `${'a'.repeat(32)}.${'b'.repeat(32)}`;
  await write({ profiles: { middle: { maxChildConcurrency: 1, additionalReviewRounds: 2 } }, functions: { [longKey]: newFunction, 'a.b': newFunction } });
  const limit = await resolveAgentPolicy(root, { ...declaration, namespace: 'a'.repeat(30) });
  assert.equal(limit.functions[longKey].roleId.length, 96);
  assert.deepEqual(limit.workShape, { maxChildConcurrency: 1, additionalReviewRounds: 2 });
  await assert.rejects(resolveAgentPolicy(root, { ...declaration, namespace: 'a'.repeat(31) }), /longer than 96/);
  await write({ functions: { 'custom.check-item': newFunction, 'custom.check_item': newFunction } });
  await assert.rejects(resolveAgentPolicy(root, declaration), /normalize to role ID/);
});

test('CP-06 resolves project-local files and rejects unsafe paths for both policy fields', async (t) => {
  const { directory, root, write } = await fixture(t);
  const external = path.join(directory, 'outside.yaml');
  await write({});
  await fs.writeFile(external, '{}');
  await fs.symlink(external, path.join(root, 'outside-link.yaml'));
  await fs.symlink('agents.yaml', path.join(root, 'inside-link.yaml'));
  assert.ok(await resolveAgentPolicy(root, { policy: './inside-link.yaml' }));
  for (const field of ['policy', 'model_policy']) {
    for (const input of [external, 'missing.yaml', '.', '../outside.yaml', 'outside-link.yaml', 'C:\\absolute.yaml']) {
      await assert.rejects(resolveAgentPolicy(root, { [field]: input }), { code: 'schema-invalid' }, `${field} ${input}`);
    }
  }
  const explicit = await fs.readFile(new URL('../policies/model-policies/codex-default-2026-12-12.yaml', import.meta.url), 'utf8');
  await fs.writeFile(path.join(root, 'models.yaml'), explicit);
  assert.ok(await resolveAgentPolicy(root, { model_policy: './models.yaml' }));
});

test('CP-02/03/08 Codex uses canonical fields and profile-independent requirements', async () => {
  const fixture = JSON.parse(await fs.readFile(new URL('../policies/fixtures/codex-rust-v0.147.0.json', import.meta.url), 'utf8'));
  const low = await buildAgentPolicy('.', { profile: 'low' });
  const middle = await buildAgentPolicy('.', { profile: 'middle' });
  const high = await buildAgentPolicy('.', { profile: 'high' });
  assert.deepEqual(JSON.parse(middle.files['launch-args.json']), fixture.exampleLaunchArgs);
  assert.equal(middle.files['config-snippet.toml'], fixture.exampleConfigSnippet);
  assert.equal(middle.metadata.adapterRevision, fixture.revision);
  assert.equal(middle.metadata.adapterCommit, fixture.commit);
  for (const [index, build] of [low, middle, high].entries()) {
    const { invariant } = JSON.parse(build.files['effective-policy.json']);
    assert.ok(build.leaderInstructions.startsWith(invariant));
    assert.match(build.leaderInstructions, new RegExp(`Plan ${index} additional review handoff`));
    assert.match(build.leaderInstructions, /failed mandatory review blocks completion/);
    assert.match(invariant, /required tests/);
    assert.match(invariant, /reviewer and implementer must be different agents/);
    assert.match(invariant, /explicit user approval/);
    assert.match(invariant, /Without approval, do not switch/);
    assert.match(build.files['app-instructions.md'], /new App chat/);
    assert.deepEqual(Object.keys(build.roles), Object.keys(middle.roles));
    for (const [name, role] of Object.entries(build.roles)) {
      const fields = Object.fromEntries(role.trimEnd().split('\n').map((line) => {
        const [key, value] = line.match(/^(\w+) = (.+)$/).slice(1);
        return [key, JSON.parse(value)];
      }));
      assert.deepEqual(Object.keys(fields), fixture.roleFields);
      assert.equal(fields.name, name);
      assert.ok(fields.model_reasoning_effort);
      assert.match(fields.developer_instructions, /Only the primary agent may delegate work or spawn child agents/);
      assert.ok(fields.developer_instructions.endsWith(invariant));
      assert.equal(build.files[`agents/${name}.toml`], role);
    }
  }
  assert.match(low.leaderInstructions, /Confirm the slot is free before starting the distinct reviewer/);
  assert.match(low.leaderInstructions, /primary implementation followed by an independent reviewer child/);
});

test('Codex TOML safely serializes quotes, newlines, controls and Unicode', async (t) => {
  const { root, write } = await fixture(t);
  const description = '"quoted" \\ path\nline\twith DEL \u007f and Unicode 🪴';
  const guidance = '"""\n[agents]\nmodel = "embedded text"';
  await write({ functions: { 'analysis.root_cause': { description, guidance } } });
  const build = await buildAgentPolicy(root, { policy: 'agents.yaml' });
  const role = build.roles.bakeflow_analysis_root_cause;
  assert.equal(role.trimEnd().split('\n').length, 5);
  assert.ok(role.includes('\\u007f'));
  assert.equal(JSON.parse(role.match(/^description = (.+)$/m)[1]), description);
  assert.ok(JSON.parse(role.match(/^developer_instructions = (.+)$/m)[1]).includes(guidance));
});
