import { z } from 'zod';
import {
  capabilityListSchema,
  loadModelPolicy,
  policyDigest,
  policyEntry,
  policyError,
  policyIdentifierSchema,
  policyTextSchema,
  readPolicyFile,
  readProjectPolicy,
  resolveModelAssignment,
  validatePolicy,
} from './model-policy.js';

const profileNames = ['low', 'middle', 'high'];
const profileSchema = z.enum(profileNames);
const namespaceSchema = z.string().regex(/^[a-z][a-z0-9_]{0,31}$/);
const functionKeySchema = z.string().regex(/^[a-z][a-z0-9_-]{0,31}\.[a-z][a-z0-9_-]{0,31}$/);

export const agentDeclarationSchema = z.strictObject({
  runtime: policyIdentifierSchema.default('codex'),
  model_policy: policyTextSchema.optional(),
  mode: z.enum(['native', 'external']).default('native'),
  profile: profileSchema.default('middle'),
  namespace: namespaceSchema.default('bakeflow'),
  policy: policyTextSchema.optional(),
});

function profileFields(schema) {
  return z.strictObject({ low: schema, middle: schema, high: schema });
}

const workShapeSchema = z.strictObject({
  maxChildConcurrency: z.int().min(1).max(6),
  additionalReviewRounds: z.int().min(0).max(2),
});
const selectionSchema = z.strictObject({
  binding: policyIdentifierSchema,
  preset: policyIdentifierSchema,
});
const functionSchema = z.strictObject({
  description: policyTextSchema,
  guidance: policyTextSchema,
  requiredCapabilities: capabilityListSchema,
  profiles: profileFields(selectionSchema),
});
const policySchema = z.strictObject({
  schemaVersion: z.literal(1),
  profiles: profileFields(workShapeSchema),
  functions: z.record(functionKeySchema, functionSchema),
});
const functionOverrideSchema = functionSchema.partial().extend({
  profiles: profileFields(selectionSchema.partial()).partial().optional(),
});
const overrideSchema = z.strictObject({
  schemaVersion: z.literal(1).optional(),
  profiles: profileFields(workShapeSchema.partial()).partial().optional(),
  functions: z.record(functionKeySchema, functionOverrideSchema).optional(),
});

const sharedInvariant = [
  '## Bakeflow shared requirements',
  '',
  '- Run the required tests and retain evidence of their results.',
  '- Obtain at least one independent review. The reviewer and implementer must be different agents.',
  '- Mark work complete only when the requested results and required checks are verified and the mandatory independent review passes. Report unresolved findings and verification gaps.',
  '- Before switching to a higher-cost or higher-resource option, or when equivalence in cost or capability is unknown, explain the reason and obtain explicit user approval. Without approval, do not switch. Keep all mandatory verification and independence requirements.',
].join('\n');

function mergeProfiles(base, overrides) {
  return Object.fromEntries(profileNames.map((profile) => [
    profile,
    { ...base[profile], ...overrides[profile] },
  ]));
}

function applyOverrides(base, overrides) {
  const functions = { ...base.functions };
  for (const [key, override] of Object.entries(overrides.functions ?? {})) {
    const previous = policyEntry(functions, key);
    if (previous && Object.hasOwn(override, 'requiredCapabilities')) {
      throw policyError('schema-invalid', `Agent function ${key} cannot override requiredCapabilities`);
    }
    functions[key] = previous ? {
      ...previous,
      ...override,
      profiles: mergeProfiles(previous.profiles, override.profiles ?? {}),
    } : validatePolicy(functionSchema, override, `new agent function ${key}`);
  }
  return {
    profiles: mergeProfiles(base.profiles, overrides.profiles ?? {}),
    functions,
  };
}

function validateRoleIds(functionKeys, namespace) {
  const identity = new Map();
  const roleIds = {};
  for (const key of functionKeys) {
    const id = `${namespace}_${key.replace(/[.-]/g, '_')}`;
    if (id.length > 96) {
      throw policyError('schema-invalid', `Function ${key} produces a role ID longer than 96 characters`);
    }
    if (identity.has(id)) {
      throw policyError('schema-invalid', `Functions ${identity.get(id)} and ${key} normalize to role ID ${id}`);
    }
    identity.set(id, key);
    roleIds[key] = id;
  }
  return roleIds;
}

export async function resolveAgentPolicy(projectRoot, agents) {
  if (agents === undefined) return null;
  const declaration = validatePolicy(agentDeclarationSchema, agents, 'agents declaration');
  const { namespace, runtime } = declaration;
  const base = validatePolicy(policySchema, await readPolicyFile(
    new URL('../policies/agent-policy.yaml', import.meta.url),
    'packaged agent policy (policies/agent-policy.yaml)',
  ), 'packaged agent policy');
  const overrides = declaration.policy ? validatePolicy(overrideSchema, await readProjectPolicy(
    projectRoot, declaration.policy, 'agent policy',
  ), 'agent policy override') : {};
  const merged = applyOverrides(base, overrides);
  const functionKeys = Object.keys(merged.functions).sort();
  const roleIds = validateRoleIds(functionKeys, namespace);
  const modelPolicy = await loadModelPolicy(projectRoot, runtime, declaration.model_policy);
  const { profile } = declaration;
  const functions = Object.fromEntries(functionKeys.map((key) => {
    const definition = merged.functions[key];
    const selection = definition.profiles[profile];
    return [key, {
      ...definition,
      roleId: roleIds[key],
      maySpawnChildren: false,
      selection,
      assignment: resolveModelAssignment(modelPolicy, runtime, selection, definition.requiredCapabilities, `${key} (${profile})`),
    }];
  }));
  const resolved = {
    schemaVersion: 1,
    runtime,
    namespace,
    profile,
    ...(declaration.mode === 'external' ? { mode: 'external' } : {}),
    workShape: merged.profiles[profile],
    profiles: merged.profiles,
    invariant: sharedInvariant,
    functions,
    modelPolicy: {
      revision: modelPolicy.revision,
      checkedAt: modelPolicy.checkedAt,
      sources: modelPolicy.sources,
      targets: modelPolicy.targets,
    },
    modelPolicyDigest: policyDigest(modelPolicy),
  };
  return { ...resolved, policyDigest: policyDigest(resolved) };
}
