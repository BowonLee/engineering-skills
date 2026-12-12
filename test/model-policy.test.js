import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import YAML from 'yaml';
import { resolveAgentPolicy } from '../src/agent-policy.js';
import { buildAgentPolicy } from '../src/codex-agent-policy.js';

const declaration = { runtime: 'codex', model_policy: 'models.yaml' };
const modelFixturePath = new URL('../policies/model-policies/codex-default-2026-12-12.yaml', import.meta.url);
const fixtureBindings = {
  economy: { lean: 'light', standard: 'normal' },
  general: { standard: 'normal', thorough: 'thorough' },
  deep: { thorough: 'thorough', extended: 'extended' },
  visual: { standard: 'normal', thorough: 'thorough', extended: 'extended' },
};

// Synthetic contracts test policy resolution without claiming provider support.
function modelFixture(provider = 'openai', runtime = 'codex') {
  const checkedAt = '2026-12-11T00:00:00Z';
  const isOpenAi = provider === 'openai';
  return {
    schemaVersion: 1,
    revision: `fixture-${provider}-${runtime}`,
    checkedAt,
    sources: { synthetic: { reference: 'Synthetic test contract', checkedAt } },
    targets: [{ runtime, surface: 'cli', versionRange: '0.147.0', source: 'synthetic' }],
    catalog: {
      fixture: {
        provider,
        model: `${provider}-synthetic`,
        capabilities: ['text', 'image'],
        nativeOptions: isOpenAi
          ? { reasoningEffort: { type: 'string', values: ['light', 'normal', 'thorough', 'extended'] } }
          : { computeBudget: { type: 'integer', values: [17] } },
        availability: { status: 'unverified', source: 'synthetic' },
        cost: { status: 'unknown', source: 'synthetic' },
      },
    },
    bindings: Object.fromEntries(Object.keys(fixtureBindings).map((key) => [key, { catalogRef: 'fixture' }])),
    presets: Object.fromEntries(Object.entries(fixtureBindings).map(([binding, presets]) => [
      binding,
      Object.fromEntries(Object.entries(presets).map(([preset, effort]) => [preset, {
        provider,
        runtime,
        options: isOpenAi ? { reasoningEffort: effort } : { computeBudget: 17 },
      }])),
    ])),
  };
}

async function fixture(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'bakeflow-model-policy-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const write = (document) => fs.writeFile(path.join(root, 'models.yaml'), YAML.stringify(document));
  return { root, write };
}

test('CP-04 explicit snapshot replaces default and a binding selects an entire catalog entry', async (t) => {
  const { root, write } = await fixture(t);
  const models = modelFixture();
  const packaged = await resolveAgentPolicy(root, { runtime: 'codex' });
  await write(models);
  const original = await resolveAgentPolicy(root, declaration);
  assert.notEqual(original.modelPolicyDigest, packaged.modelPolicyDigest);
  assert.equal(original.invariant, packaged.invariant);
  assert.deepEqual(original.workShape, packaged.workShape);
  assert.equal(original.functions['review.general'].assignment.model, 'openai-synthetic');

  models.catalog.alternative = { ...models.catalog.fixture, model: 'alternate-synthetic' };
  models.bindings.general.catalogRef = 'alternative';
  await write(models);
  const changed = await buildAgentPolicy(root, declaration);
  assert.match(changed.roles.bakeflow_review_general, /^model = "alternate-synthetic"$/m);
  assert.match(changed.roles.bakeflow_exploration_symbol_lookup, /^model = "openai-synthetic"$/m);
  models.catalog.alternative.nativeOptions = { reasoningEffort: { type: 'string', values: ['normal'] } };
  await write(models);
  await assert.rejects(buildAgentPolicy(root, declaration), { code: 'policy-unresolved' });
});

test('CP-13/14 core resolves distinct provider schemas without translating options', async (t) => {
  const { root, write } = await fixture(t);
  await write(modelFixture());
  const openai = await resolveAgentPolicy(root, declaration);
  const anthropicFixture = modelFixture('anthropic');
  await write(anthropicFixture);
  const anthropic = await resolveAgentPolicy(root, declaration);
  assert.equal(anthropic.invariant, openai.invariant);
  assert.deepEqual(anthropic.workShape, openai.workShape);
  for (const [key, fn] of Object.entries(anthropic.functions)) {
    const original = openai.functions[key];
    assert.equal(fn.roleId, original.roleId);
    assert.deepEqual(fn.selection, original.selection);
    assert.deepEqual(fn.requiredCapabilities, original.requiredCapabilities);
    assert.equal(fn.assignment.provider, 'anthropic');
    assert.deepEqual(fn.assignment.nativeOptions, { computeBudget: 17 });
  }
  await assert.rejects(buildAgentPolicy(root, declaration), { code: 'runtime-unsupported' });

  anthropicFixture.presets.general.thorough.provider = 'openai';
  await write(anthropicFixture);
  await assert.rejects(resolveAgentPolicy(root, declaration), { code: 'policy-unresolved' });
  await write(modelFixture('anthropic', 'future-runtime'));
  const future = { ...declaration, runtime: 'future-runtime' };
  assert.equal((await resolveAgentPolicy(root, future)).runtime, 'future-runtime');
  await assert.rejects(buildAgentPolicy(root, future), { code: 'adapter-unavailable' });
  await assert.rejects(buildAgentPolicy(root, { runtime: 'future-runtime' }), { code: 'adapter-unavailable' });
});

test('CP-06/14 fail closed on missing capabilities, native option types, and route mismatches', async (t) => {
  const { root, write } = await fixture(t);
  const cases = [
    ['policy-unresolved', (models) => { models.catalog.fixture.capabilities = ['text']; }],
    ['policy-unresolved', (models) => { delete models.bindings.general; }],
    ['policy-unresolved', (models) => { delete models.presets.general.thorough; }],
    ['policy-unresolved', (models) => { models.presets.general.thorough.options.reasoningEffort = 17; }],
    ['policy-unresolved', (models) => { models.presets.general.thorough.options.reasoningEffort = 'other'; }],
    ['runtime-unverified', (models) => { delete models.catalog.fixture.nativeOptions.reasoningEffort; }],
    ['runtime-unverified', (models) => { models.presets.general.thorough.runtime = 'other-runtime'; }],
    ['runtime-unverified', (models) => { models.targets[0].runtime = 'other-runtime'; }],
    ['runtime-unverified', (models) => { models.targets[0].versionRange = '0.146.0'; }],
    ['schema-invalid', (models) => { models.presets.general.thorough.options.reasoningEffort = null; }],
    ['schema-invalid', (models) => { models.targets[0].source = 'no-evidence'; }],
    ['schema-invalid', (models) => { delete models.revision; }],
    ['schema-invalid', (models) => { models.targets.push(models.targets[0]); }],
    ['schema-invalid', (models) => { models.credentials = 'forbidden-field'; }],
    ['schema-invalid', (models) => { models.presets.general.thorough.options.api_key = 'forbidden-option'; }],
  ];
  for (const [code, change] of cases) {
    const models = modelFixture();
    change(models);
    await write(models);
    await assert.rejects(buildAgentPolicy(root, declaration), { code });
  }
});

test('CP-14 Codex rejects omitted effort and additional native options', async (t) => {
  const { root, write } = await fixture(t);
  const models = modelFixture();
  models.presets.general.thorough.options = {};
  await write(models);
  await assert.rejects(buildAgentPolicy(root, declaration), { code: 'policy-unresolved', message: /requires explicit reasoningEffort/ });

  models.catalog.fixture.nativeOptions.extra = { type: 'boolean' };
  models.presets.general.thorough.options = { reasoningEffort: 'thorough', extra: true };
  await write(models);
  await assert.rejects(buildAgentPolicy(root, declaration), { code: 'runtime-unsupported', message: /cannot deliver options extra/ });

  models.catalog.fixture.nativeOptions.reasoningEffort.values.push('none');
  models.presets.general.thorough.options = { reasoningEffort: 'none' };
  await write(models);
  await assert.rejects(buildAgentPolicy(root, declaration), { code: 'runtime-unsupported', message: /explicit supported reasoning effort token/ });
});

test('CP-15 canonical key order preserves bytes and policy changes invalidate digests', async (t) => {
  const { root, write } = await fixture(t);
  const models = modelFixture();
  const reorder = (value) => {
    if (Array.isArray(value)) return value.map(reorder);
    if (value === null || typeof value !== 'object') return value;
    return Object.fromEntries(Object.entries(value).reverse().map(([key, child]) => [key, reorder(child)]));
  };
  await write(models);
  const first = await buildAgentPolicy(root, declaration);
  await write(reorder(models));
  assert.deepEqual(await buildAgentPolicy(root, declaration), first);
  assert.equal(first.metadata.runtimeAvailability, 'unverified');
  assert.equal(first.metadata.surfaces.cli.status, 'unverified');
  assert.equal(first.metadata.surfaces.app.status, 'unverified');
  const effective = JSON.parse(first.files['effective-policy.json']);
  assert.deepEqual(effective.functions['review.general'].assignment.cost, { status: 'unknown', source: 'synthetic' });

  models.revision = 'changed-revision';
  await write(models);
  const changed = await buildAgentPolicy(root, declaration);
  assert.notEqual(changed.modelPolicyDigest, first.modelPolicyDigest);
  assert.notEqual(changed.policyDigest, first.policyDigest);
  assert.deepEqual(changed.roles, first.roles);
  models.catalog.fixture.availability.status = 'retired';
  await write(models);
  await assert.rejects(buildAgentPolicy(root, declaration), { code: 'policy-unresolved', message: /is retired/ });
});

test('CP-11 bundled snapshot records separate discovery and runtime evidence without a live probe', async () => {
  const snapshot = YAML.parse(await fs.readFile(modelFixturePath, 'utf8'));
  assert.ok(snapshot.checkedAt);
  assert.ok(snapshot.sources['codex-app-catalog'].checkedAt);
  assert.match(snapshot.sources['cli-account-probe'].notes, /model_not_in_accessible_catalog/);
  const generated = await buildAgentPolicy('.', {});
  assert.equal(generated.metadata.modelPolicyRevision, snapshot.revision);
  const active = JSON.parse(generated.files['effective-policy.json']);
  assert.ok(active.modelPolicy.sources['cli-account-probe'].checkedAt);
  for (const { assignment } of Object.values(active.functions)) {
    assert.equal(assignment.availability.status, 'unverified');
    assert.equal(assignment.cost.status, 'unknown');
    const source = active.modelPolicy.sources[assignment.availability.source];
    assert.ok(source.checkedAt);
  }
});
