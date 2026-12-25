import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { buildAgentPolicy } from './codex-agent-policy.js';
import { reconcileAgentPolicy, inspectAgentPolicyInstallation } from './agent-policy-install.js';

export const agentPolicyOutputRoot = (root) => path.join(root, '.engineering', 'generated', 'codex', 'agent-policy');

// Generated output must never follow a project-controlled link outside its tree.
async function assertPlainPath(root, target) {
  const relative = path.relative(root, target);
  if (relative.startsWith('..') || path.isAbsolute(relative)) throw new Error('Unsafe agent-policy output path');
  let current = root;
  for (const segment of relative.split(path.sep)) {
    current = path.join(current, segment);
    try {
      const stat = await fs.lstat(current);
      if (stat.isSymbolicLink()) throw new Error(`Agent-policy output must not follow symlink: ${current}`);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }
}

async function writeAtomically(target, content) {
  const temporary = `${target}.${randomUUID()}.tmp`;
  try {
    await fs.writeFile(temporary, content, { flag: 'wx' });
    await fs.rename(temporary, target);
  } finally {
    await fs.rm(temporary, { force: true });
  }
}

async function writeGenerated(root, output, files) {
  for (const relative of Object.keys(files)) {
    const target = path.resolve(output, relative);
    if (!target.startsWith(`${output}${path.sep}`)) throw new Error('Unsafe generated filename');
    await assertPlainPath(root, target);
  }
  const rolesDir = path.join(output, 'agents');
  await assertPlainPath(root, rolesDir);
  const existing = await fs.readdir(rolesDir, { withFileTypes: true }).catch((error) => {
    if (error.code === 'ENOENT') return [];
    throw error;
  });
  for (const entry of existing) {
    if (!entry.isFile() || !entry.name.endsWith('.toml')) throw new Error(`Unexpected generated role entry: ${entry.name}`);
  }
  for (const [relative, content] of Object.entries(files)) {
    const target = path.join(output, relative);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await writeAtomically(target, content);
  }
  for (const entry of existing) {
    if (!Object.hasOwn(files, `agents/${entry.name}`)) await fs.unlink(path.join(rolesDir, entry.name));
  }
}

export async function prepareAgentPolicy(projectRoot, desired, options = {}) {
  const root = await fs.realpath(projectRoot);
  const output = agentPolicyOutputRoot(root);
  if (desired) await writeGenerated(root, output, desired.files);
  if (options.installAgentPolicy) {
    const inventoryPath = path.join(output, 'role-inventory.json');
    if (desired) {
      await assertPlainPath(root, inventoryPath);
      const stat = await fs.lstat(inventoryPath).catch((error) => { if (error.code === 'ENOENT') return null; throw error; });
      if (stat && !stat.isFile()) throw new Error('Role inventory destination must be a regular file');
    }
    const installed = await reconcileAgentPolicy(root, desired, options.agentPolicyInstallOptions);
    if (desired && installed.inventory) {
      const report = { ...installed.inventory, phase: 'preflight', policyDigest: desired.policyDigest, modelPolicyDigest: desired.modelPolicyDigest };
      try {
        await writeAtomically(inventoryPath, `${JSON.stringify(report, null, 2)}\n`);
      } catch (error) {
        // Installation has already committed; diagnostics failure is not rollback.
        installed.diagnosticWarning = `Installed; inventory publication failed: ${error.message}`;
      }
    }
    return { ...installed, outputPath: output };
  }
  return desired ? { status: 'generated', outputPath: output } : null;
}

export async function checkAgentPolicy(projectRoot, agents) {
  let desired;
  try {
    desired = await buildAgentPolicy(projectRoot, agents);
  } catch (error) {
    return [
      { name: 'Agent policy', status: 'fail', code: 'policy-invalid', message: `policy-invalid: ${error.code || 'invalid'}: ${error.message}` },
      ...await inspectAgentPolicyInstallation(projectRoot, undefined),
    ];
  }
  const checks = [];
  if (desired) {
    const output = agentPolicyOutputRoot(projectRoot);
    try {
      await assertPlainPath(projectRoot, output);
      const exists = await fs.stat(output).then(() => true).catch((error) => {
        if (error.code === 'ENOENT') return false;
        throw error;
      });
      let current = exists;
      if (exists) {
        for (const [relative, expected] of Object.entries(desired.files)) {
          const target = path.join(output, relative);
          await assertPlainPath(projectRoot, target);
          const actual = await fs.readFile(target, 'utf8').catch((error) => {
            if (error.code === 'ENOENT') return null;
            throw error;
          });
          if (actual !== expected) current = false;
        }
        const roleNames = await fs.readdir(path.join(output, 'agents')).catch((error) => {
          if (error.code === 'ENOENT') return [];
          throw error;
        });
        if (roleNames.some((name) => !Object.hasOwn(desired.files, `agents/${name}`))) current = false;
      }
      checks.push({ name: 'Agent policy desired', status: current ? 'pass' : exists ? 'fail' : 'warn', code: current ? 'desired-current' : exists ? 'desired-stale' : 'desired-absent', message: current ? 'desired-current (static only; runtime unverified)' : exists ? 'desired-stale; run bakeflow prepare codex' : 'desired-absent; run bakeflow prepare codex' });
      const qaPath = path.join(output, 'qa-report.json');
      await assertPlainPath(projectRoot, qaPath);
      if (await fs.stat(qaPath).then((stat) => stat.isFile(), (error) => { if (error.code === 'ENOENT') return false; throw error; })) {
        checks.push({ name: 'Agent policy QA', status: 'info', code: 'qa-present', message: 'QA report present only; contents are not runtime verification' });
      }
    } catch (error) {
      checks.push({ name: 'Agent policy desired', status: 'fail', code: 'desired-invalid', message: error.message });
    }
  }
  try {
    checks.push(...await inspectAgentPolicyInstallation(projectRoot, desired));
  } catch (error) {
    checks.push({ name: 'Agent policy installation', status: 'fail', code: 'installation-invalid', message: error.message });
  }
  return checks;
}
