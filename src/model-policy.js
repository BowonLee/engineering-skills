import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import YAML from 'yaml';
import { z } from 'zod';

export const policyIdentifierSchema = z.string().regex(/^[a-z][a-z0-9_-]{0,63}$/);
export const policyTextSchema = z.string().refine((value) => (
  value.trim().length > 0 && !/[\uD800-\uDFFF]/u.test(value)
), 'Expected non-blank text with valid Unicode');
export const capabilityListSchema = z.array(policyIdentifierSchema).min(1).refine((items) => (
  new Set(items).size === items.length
), 'Capability names must be unique');

const timestamp = z.iso.datetime({ offset: true });
const credentialNames = new Set([
  'apikey', 'accesstoken', 'authtoken', 'bearertoken', 'refreshtoken', 'authorization',
  'password', 'credential', 'credentials', 'secret', 'clientsecret', 'privatekey', 'token',
]);
const nativeOptionName = z.string().regex(/^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/).refine((key) => (
  !credentialNames.has(key.replace(/[-_]/g, '').toLowerCase())
), 'Credentials cannot be model policy options');
const nativeOptionValue = z.union([policyTextSchema, z.number(), z.boolean()]);
const nativeOptionSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('string'), values: z.array(policyTextSchema).min(1) }),
  z.strictObject({ type: z.literal('integer'), values: z.array(z.int()).min(1).optional() }),
  z.strictObject({ type: z.literal('number'), values: z.array(z.number()).min(1).optional() }),
  z.strictObject({ type: z.literal('boolean') }),
]);

const modelPolicySchema = z.strictObject({
  schemaVersion: z.literal(1),
  revision: policyTextSchema,
  checkedAt: timestamp,
  sources: z.record(policyIdentifierSchema, z.strictObject({
    reference: policyTextSchema,
    checkedAt: timestamp,
    notes: policyTextSchema.optional(),
  })),
  targets: z.array(z.strictObject({
    runtime: policyIdentifierSchema,
    surface: policyIdentifierSchema,
    versionRange: policyTextSchema,
    source: policyIdentifierSchema,
  })).min(1),
  catalog: z.record(policyIdentifierSchema, z.strictObject({
    provider: policyIdentifierSchema,
    model: z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,255}$/),
    capabilities: capabilityListSchema,
    nativeOptions: z.record(nativeOptionName, nativeOptionSchema),
    availability: z.strictObject({
      status: z.enum(['unverified', 'available', 'unavailable', 'retired']),
      source: policyIdentifierSchema,
    }),
    cost: z.discriminatedUnion('status', [
      z.strictObject({ status: z.literal('unknown'), source: policyIdentifierSchema }),
      z.strictObject({
        status: z.literal('known'),
        source: policyIdentifierSchema,
        amount: z.number().nonnegative(),
        currency: z.string().regex(/^[A-Z]{3}$/),
        unit: policyTextSchema,
        billing: policyIdentifierSchema,
      }),
    ]),
  })),
  bindings: z.record(policyIdentifierSchema, z.strictObject({ catalogRef: policyIdentifierSchema })),
  presets: z.record(policyIdentifierSchema, z.record(policyIdentifierSchema, z.strictObject({
    provider: policyIdentifierSchema,
    runtime: policyIdentifierSchema,
    options: z.record(nativeOptionName, nativeOptionValue),
  }))),
});

const defaultModelPolicies = {
  codex: new URL('../policies/model-policies/codex-default-2026-12-12.yaml', import.meta.url),
};

export function policyError(code, message) {
  return Object.assign(new Error(`${code}: ${message}`), { code });
}

export function validatePolicy(schema, document, label) {
  const result = schema.safeParse(document);
  if (result.success) return result.data;
  const details = result.error.issues.map((issue) => (
    `${issue.path.join('.') || '(root)'} ${issue.message}`
  ));
  throw policyError('schema-invalid', `${label}: ${details.join('; ')}`);
}

export async function readPolicyFile(filePath, label) {
  let content;
  try {
    const stat = await fs.stat(filePath);
    if (!stat.isFile()) throw new Error('expected a regular file');
    content = await fs.readFile(filePath, 'utf8');
  } catch (error) {
    throw policyError('schema-invalid', `${label}: cannot read policy file (${error.code ?? error.message})`);
  }
  try {
    return YAML.parse(content, (key, value) => {
      // Zod drops __proto__ during parsing. Reject it before schema validation.
      if (key === '__proto__') throw policyError('schema-invalid', `${label}: invalid key __proto__`);
      return value;
    }, { prettyErrors: false });
  } catch (error) {
    if (error.code === 'schema-invalid') throw error;
    throw policyError('schema-invalid', `${label}: invalid YAML (${error.code ?? error.name})`);
  }
}

export async function readProjectPolicy(projectRoot, inputPath, label) {
  if (path.isAbsolute(inputPath) || /^[A-Za-z]:/.test(inputPath)
    || inputPath.includes('\\') || inputPath.split('/').includes('..')) {
    throw policyError('schema-invalid', `${label}: use a relative path within the project root`);
  }
  let root;
  let realPath;
  try {
    root = await fs.realpath(projectRoot);
    realPath = await fs.realpath(path.resolve(root, inputPath));
  } catch (error) {
    throw policyError('schema-invalid', `${label}: cannot resolve ${inputPath} (${error.code ?? error.name})`);
  }
  const relative = path.relative(root, realPath);
  if (relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    throw policyError('schema-invalid', `${label}: ${inputPath} resolves outside the project root`);
  }
  return readPolicyFile(realPath, `${label} (${inputPath})`);
}

export function policyEntry(record, key) {
  return Object.hasOwn(record, key) ? record[key] : undefined;
}

export function policyJson(value) {
  // Canonical key order is shared by digests and artifacts. Array order is policy data.
  return `${JSON.stringify(value, (_key, entry) => {
    if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) return entry;
    return Object.fromEntries(Object.keys(entry).sort().map((key) => [key, entry[key]]));
  }, 2)}\n`;
}

export function policyDigest(value) {
  return createHash('sha256').update(policyJson(value)).digest('hex');
}

export async function loadModelPolicy(projectRoot, runtime, inputPath) {
  const label = inputPath ? `model policy (${inputPath})` : `packaged ${runtime} model policy`;
  const packagedPath = policyEntry(defaultModelPolicies, runtime);
  if (!inputPath && !packagedPath) {
    throw policyError('adapter-unavailable', `No default model policy is available for runtime ${runtime}`);
  }
  const document = inputPath
    ? await readProjectPolicy(projectRoot, inputPath, 'model policy')
    : await readPolicyFile(packagedPath, `${label} (${packagedPath.pathname})`);
  const modelPolicy = validatePolicy(modelPolicySchema, document, label);
  const targetIds = new Set();
  for (const target of modelPolicy.targets) {
    const id = `${target.runtime}/${target.surface}`;
    if (targetIds.has(id)) throw policyError('schema-invalid', `${label}: duplicate target ${id}`);
    targetIds.add(id);
  }

  const sources = modelPolicy.targets.map((target) => target.source);
  for (const entry of Object.values(modelPolicy.catalog)) {
    sources.push(entry.availability.source, entry.cost.source);
  }
  for (const source of sources) {
    if (!Object.hasOwn(modelPolicy.sources, source)) {
      throw policyError('schema-invalid', `${label}: missing evidence source ${source}`);
    }
  }
  return modelPolicy;
}

export function resolveModelAssignment(policy, runtime, selection, requiredCapabilities, label) {
  const { binding, preset } = selection;
  const reference = policyEntry(policy.bindings, binding);
  const candidate = reference && policyEntry(policy.catalog, reference.catalogRef);
  if (!candidate) {
    throw policyError('policy-unresolved', `${label}: no catalog entry for binding ${binding}`);
  }
  const presets = policyEntry(policy.presets, binding);
  const settings = presets && policyEntry(presets, preset);
  if (!settings || settings.provider !== candidate.provider) {
    throw policyError('policy-unresolved', `${label}: no ${candidate.provider} preset ${binding}/${preset}`);
  }
  if (settings.runtime !== runtime || !policy.targets.some((target) => target.runtime === runtime)) {
    throw policyError('runtime-unverified', `${label}: preset ${binding}/${preset} does not target ${runtime}`);
  }
  if (['unavailable', 'retired'].includes(candidate.availability.status)) {
    throw policyError('policy-unresolved', `${label}: ${candidate.model} is ${candidate.availability.status}`);
  }
  const missing = requiredCapabilities.filter((capability) => !candidate.capabilities.includes(capability));
  if (missing.length) {
    throw policyError('policy-unresolved', `${label}: ${candidate.model} is missing capabilities ${missing.join(', ')}`);
  }
  for (const [key, value] of Object.entries(settings.options)) {
    const option = policyEntry(candidate.nativeOptions, key);
    if (!option) {
      throw policyError('runtime-unverified', `${label}: ${candidate.model} has no support evidence for option ${key}`);
    }
    const correctType = option.type === 'integer' ? Number.isSafeInteger(value) : typeof value === option.type;
    if (!correctType || (option.values && !option.values.includes(value))) {
      throw policyError('policy-unresolved', `${label}: ${candidate.model} does not support the preset value for ${key}`);
    }
  }
  return {
    catalogRef: reference.catalogRef,
    provider: candidate.provider,
    model: candidate.model,
    nativeOptions: settings.options,
    availability: candidate.availability,
    cost: candidate.cost,
  };
}
