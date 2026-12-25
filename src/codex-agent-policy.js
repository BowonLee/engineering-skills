import { resolveAgentPolicy } from './agent-policy.js';
import { policyDigest, policyError, policyJson } from './model-policy.js';

const compatibility = {
  revision: 'rust-v0.147.0',
  commit: 'be6e8eac029b183056b7e4402879f15d2c85f61b',
  cliVersion: '0.147.0',
};
const concurrencyKey = 'max_concurrent_threads_per_session';

function validateTarget(policy) {
  if (policy.runtime !== 'codex') {
    throw policyError('adapter-unavailable', `No agent policy adapter is implemented for ${policy.runtime}`);
  }
  const cliTarget = policy.modelPolicy.targets.find(({ runtime, surface }) => (
    runtime === 'codex' && surface === 'cli'
  ));
  if (cliTarget?.versionRange !== compatibility.cliVersion) {
    throw policyError('runtime-unverified', `Model policy needs a Codex CLI target for the pinned ${compatibility.cliVersion} contract`);
  }
  for (const [key, { assignment }] of Object.entries(policy.functions)) {
    if (assignment.provider !== 'openai') {
      throw policyError('runtime-unsupported', `${key}: Codex adapter has no delivery mapping for provider ${assignment.provider}`);
    }
    const { reasoningEffort, ...unmapped } = assignment.nativeOptions;
    if (Object.keys(unmapped).length) {
      throw policyError('runtime-unsupported', `${key}: Codex adapter cannot deliver options ${Object.keys(unmapped).sort().join(', ')}`);
    }
    if (reasoningEffort === undefined) {
      throw policyError('policy-unresolved', `${key}: Codex requires explicit reasoningEffort for every generated role`);
    }
    if (typeof reasoningEffort !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_.-]*$/.test(reasoningEffort)
      || reasoningEffort.toLowerCase() === 'none') {
      throw policyError('runtime-unsupported', `${key}: Codex requires an explicit supported reasoning effort token`);
    }
  }
}

function tomlString(value) {
  // JSON basic-string escapes are valid TOML. TOML also requires escaping DEL.
  return JSON.stringify(value).replace(/\u007f/g, '\\u007f');
}

function renderChild(key, fn, invariant) {
  const instructions = [
    `## Assigned function ${key}`,
    '',
    'Work within the task and file scope assigned by the primary agent. Only the primary agent may delegate work or spawn child agents.',
    'Apply the task guidance within the shared requirements below.',
    '',
    fn.guidance,
    '',
    'Return the result, changed files or findings, verification evidence, and unresolved blockers to the primary agent. Include an explicit disposition when reviewing.',
    '',
    invariant,
  ].join('\n');
  const { model, nativeOptions } = fn.assignment;
  const fields = {
    name: fn.roleId,
    description: fn.description,
    model,
    model_reasoning_effort: nativeOptions.reasoningEffort,
    developer_instructions: instructions,
  };
  return `${Object.entries(fields).map(([key, value]) => `${key} = ${tomlString(value)}`).join('\n')}\n`;
}

function renderExternal(policy) {
  const { maxChildConcurrency, additionalReviewRounds } = policy.workShape;
  return [
    '## External coordination',
    '',
    'The external leader alone manages team size, delegation, worker lifecycle and review assignments. Workers return evidence to that leader. Do not start another team or spawn children to apply this policy.',
    'The external leader applies the shared verification requirements once across the team. Workers must not independently request another review.',
    'Reuse existing independent review evidence for the same change when it meets the requirements. Report gaps to the leader.',
    `Profile ${policy.profile} team-wide recommendations: up to ${maxChildConcurrency} workers, ${additionalReviewRounds} additional review rounds. Do not multiply these per worker.`,
    'Keep host role settings intact. Treat fixed model differences as constraints. Report conflicts and mark unconfirmed assignments unverified. Never bypass approval or required checks.',
    '',
    policy.invariant,
    '',
    '### Model recommendations by function',
    ...Object.entries(policy.functions).map(([key, { assignment }]) =>
      `- ${key}: ${assignment.model} / ${assignment.nativeOptions.reasoningEffort}`),
    '',
  ].join('\n');
}

function renderLeader(policy) {
  const { maxChildConcurrency, additionalReviewRounds } = policy.workShape;
  const release = maxChildConcurrency === 1 ? [
    '- If a child implements the change, await completion, capture the result, and close or release its thread using the surface lifecycle controls. Confirm the slot is free before starting the distinct reviewer. Apply the same sequence to each additional handoff.',
    '- If the surface cannot release a completed child thread, use primary implementation followed by an independent reviewer child. Preserve the cap and all required review handoffs. Report a blocker if the surface cannot support the required review sequence.',
  ] : [];
  return [
    policy.invariant,
    '',
    '## Primary agent coordination',
    '',
    'These duties apply only to the primary agent. A child that inherits this file follows its assigned function and returns evidence to the primary.',
    '',
    `- Use the ${policy.profile} profile. Keep at most ${maxChildConcurrency} spawned threads open across the session, excluding the primary. Verify that the runtime cap is active for the surface where it is used.`,
    '- Delegate bounded tasks using the listed functions. Assign a different agent to independently review the implementation after its evidence is available.',
    `- Plan ${additionalReviewRounds} additional review handoff${additionalReviewRounds === 1 ? '' : 's'} after the mandatory review. A failed mandatory review blocks completion regardless of the additional handoffs.`,
    ...release,
    '- Record implementer and reviewer identities, test results, review dispositions, and remaining gaps.',
    '- If model settings conflict, record requested, configured, and observed settings alongside the surface, version, and failure class. A fixed host role requires an authorized application or reload path. Recheck current support before changing managed policy. A retry requires changed evidence or settings and is limited to two attempts per conflict.',
    '- Consider only explicitly allowed alternatives within the approved cost and capability bounds. Keep the shared approval and verification requirements for any switch.',
    '',
    '### Project roles',
    '',
    ...Object.entries(policy.functions).map(([key, fn]) => `- \`${fn.roleId}\` for \`${key}\``),
    '',
  ].join('\n');
}

function renderAppInstructions(cap) {
  return [
    '# Activate the concurrency setting in Codex App',
    '',
    'Review `config-snippet.toml` and manually integrate the `[agents]` value into the trusted project `.codex/config.toml`. Resolve an existing table or key conflict before saving. Start a new App chat in the trusted project.',
    '',
    `For App QA, open ${cap} long-lived child thread${cap === 1 ? '' : 's'} and request one more. Record the observed open count, how the extra request was handled, and the App build. The cap remains unverified until the count is observed.`,
    '',
    'Record role discovery, selected model and effort, and review adherence independently. Ask a separate reviewer to verify the QA evidence.',
    '',
  ].join('\n');
}

export async function buildAgentPolicy(projectRoot, agents) {
  const resolved = await resolveAgentPolicy(projectRoot, agents);
  if (!resolved) return null;
  validateTarget(resolved);
  const { policyDigest: resolvedPolicyDigest, ...policy } = resolved;
  const { namespace, profile, runtime, modelPolicyDigest } = policy;
  const external = policy.mode === 'external';
  const effective = { ...policy, adapter: compatibility, resolvedPolicyDigest };
  const digest = policyDigest(effective);
  const metadata = {
    schemaVersion: 1,
    namespace,
    profile,
    mode: policy.mode ?? 'native',
    runtime,
    policyDigest: digest,
    modelPolicyDigest,
    modelPolicyRevision: policy.modelPolicy.revision,
    adapterRevision: compatibility.revision,
    adapterCommit: compatibility.commit,
    runtimeAvailability: 'unverified',
    surfaces: {
      cli: { versionRange: compatibility.cliVersion, status: 'unverified' },
      app: {
        versionRange: policy.modelPolicy.targets.find((target) => target.runtime === runtime && target.surface === 'app')?.versionRange ?? 'unverified',
        status: 'unverified',
      },
    },
  };
  const maxChildren = policy.workShape.maxChildConcurrency;
  const leaderInstructions = external ? renderExternal(policy) : renderLeader(policy);
  const roles = external ? {} : Object.fromEntries(Object.entries(policy.functions).map(([key, fn]) => [
    fn.roleId, renderChild(key, fn, policy.invariant),
  ]));
  const files = {
    'effective-policy.json': policyJson(effective),
    'metadata.json': policyJson(metadata),
    'leader-instructions.md': leaderInstructions,
    'app-instructions.md': external ? 'Use the external leader instructions. Check any previously applied native limits.\n' : renderAppInstructions(maxChildren),
    'config-snippet.toml': external ? '# External coordination owns concurrency.\n' : `[agents]\n${concurrencyKey} = ${maxChildren}\n`,
    'launch-args.json': policyJson(external ? [] : ['-c', `agents.${concurrencyKey}=${maxChildren}`]),
    ...Object.fromEntries(Object.entries(roles).map(([role, content]) => [`agents/${role}.toml`, content])),
  };
  return { mode: metadata.mode, files, roles, leaderInstructions, namespace, policyDigest: digest, modelPolicyDigest, metadata };
}
