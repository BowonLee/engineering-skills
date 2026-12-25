import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { inspectAgentPolicyInstallation, reconcileAgentPolicy } from '../src/agent-policy-install.js';

const statePath = '.engineering/agent-policy-install.json';
const journalPath = '.engineering/agent-policy-install.journal.json';
const lockPath = '.engineering/agent-policy-install.lock';
const roleId = 'bakeflow_review_general';
const configPath = '.codex/config.toml';
const rolePath = (name) => `.codex/agents/${name}.toml`;
const start = '<!-- BAKEFLOW:AGENT-POLICY:START -->';

function desired(namespace = 'bakeflow', version = 1, tasks = ['review_general']) {
  return {
    namespace,
    roles: Object.fromEntries(tasks.map((task) => {
      const id = `${namespace}_${task}`;
      return [id, `name = "${id}"\ndescription = "role ${version}"\n`];
    })),
    leaderInstructions: `Coordinate review v${version}.\n`,
    policyDigest: String(version).repeat(64),
    modelPolicyDigest: 'a'.repeat(64),
  };
}

async function fixture(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'bakeflow-agent-install-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  return root;
}

async function write(root, relative, contents) {
  const file = path.join(root, relative);
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, contents);
}

async function read(root, relative) {
  return fs.readFile(path.join(root, relative), 'utf8');
}

async function state(root) {
  return JSON.parse(await read(root, statePath));
}

async function codes(root, policy) {
  return (await inspectAgentPolicyInstallation(root, policy)).map(({ code }) => code);
}

async function tree(root, base = '') {
  const result = [];
  const entries = await fs.readdir(path.join(root, base), { withFileTypes: true });
  entries.sort((left, right) => left.name.localeCompare(right.name, 'en'));
  for (const entry of entries) {
    const rel = path.join(base, entry.name);
    if (entry.isDirectory()) {
      result.push([rel, 'directory'], ...await tree(root, rel));
    } else if (entry.isSymbolicLink()) {
      result.push([rel, await fs.readlink(path.join(root, rel))]);
    } else {
      result.push([rel, await fs.readFile(path.join(root, rel))]);
    }
  }
  return result;
}

test('install, idempotence, namespace transition, stale inspection and disabled tombstone', async (t) => {
  const root = await fixture(t);
  const unmanaged = Buffer.from([0xff, 10, ...Buffer.from('# User instructions\r\nLast line')]);
  await write(root, 'AGENTS.md', unmanaged);
  await write(root, configPath, '[agents]\nmax_concurrent_threads_per_session = 3\n');
  await write(root, '.codex/skills/user/SKILL.md', 'user skill');
  await write(root, '.codex/agents/nested/spare.toml', 'name = "spare"\n');
  await write(root, '.omx/state/metadata.json', 'installer state');
  await write(root, '.engineering/generated/codex/agent-policy/diagnostic.json', 'desired diagnostics');
  const protectedBefore = new Map(await tree(root));
  const first = desired('bakeflow', 1, ['test_scenario', 'review_general']);
  assert.deepEqual(await codes(root, first), ['not-installed']);
  assert.deepEqual(await codes(root, null), []);
  assert.equal((await reconcileAgentPolicy(root, first)).status, 'installed');
  const active = await state(root);
  assert.deepEqual(Object.keys(active.installedPaths), [rolePath(roleId), rolePath('bakeflow_test_scenario')]);
  assert.equal((await reconcileAgentPolicy(root, first)).changed, false);
  assert.deepEqual(await state(root), active);
  assert.deepEqual(await codes(root, first), ['installed-current']);
  assert.deepEqual(await codes(root, null), ['installed-but-disabled']);

  const second = desired('local', 2);
  assert.deepEqual(await codes(root, second), ['installed-stale']);
  await fs.appendFile(path.join(root, 'AGENTS.md'), 'User addition ending without LF');
  await reconcileAgentPolicy(root, second);
  await assert.rejects(read(root, rolePath(roleId)), { code: 'ENOENT' });
  await assert.rejects(read(root, rolePath('bakeflow_test_scenario')), { code: 'ENOENT' });
  assert.deepEqual(Object.keys((await state(root)).installedPaths), [rolePath('local_review_general')]);
  assert.deepEqual(await codes(root, second), ['installed-current']);

  assert.equal((await reconcileAgentPolicy(root, null)).status, 'disabled');
  const disabled = await state(root);
  assert.equal(disabled.previousDigest, second.policyDigest);
  assert.equal(disabled.status, 'disabled');
  assert.equal((await reconcileAgentPolicy(root, null)).changed, false);
  assert.deepEqual(await codes(root, null), ['disabled-clean']);
  const after = new Map(await tree(root));
  for (const [entry, bytes] of protectedBefore) {
    if (entry !== 'AGENTS.md') assert.deepEqual(after.get(entry), bytes, entry);
  }
  assert.deepEqual(after.get('AGENTS.md'), Buffer.concat([unmanaged, Buffer.from('User addition ending without LF')]));
  assert.equal(after.has(rolePath('local_review_general')), false);
  assert.equal(after.has(lockPath), false);
  assert.equal(after.has(journalPath), false);
});

test('disable preserves empty user AGENTS and removes a Bakeflow-created AGENTS', async (t) => {
  for (const original of [null, '', 'User\r\n']) {
    const root = await fixture(t);
    if (original !== null) await write(root, 'AGENTS.md', original);
    await reconcileAgentPolicy(root, desired());
    await reconcileAgentPolicy(root, null);
    if (original === null) await assert.rejects(read(root, 'AGENTS.md'), { code: 'ENOENT' });
    else assert.equal(await read(root, 'AGENTS.md'), original);
  }
});

const collisions = [
  ['unowned filename', [[rolePath(roleId), 'name = "unrelated"\n']], /unowned role/],
  ['semantic name', [[rolePath('misleading'), `name = "  ${roleId}  "\n`]], /role collision/],
  ['Rust whitespace and Unicode escapes', [[rolePath('misleading'), `name = "\\u0085${roleId}\\u0085"\n`]], /role collision/],
  ['nested role', [['.codex/agents/deep/other.toml', `name = "  ${roleId}  "\n`]], /role collision/],
  ['nested duplicate', [
    ['.codex/agents/deep/first.toml', 'name = " duplicate "\n'],
    ['.codex/agents/other/second.toml', 'name = "duplicate"\n'],
  ], /role collision.*duplicate/],
  ['blank name', [[rolePath('blank'), 'name = "   "\n']], /uninspectable.*blank/],
  ['missing auto-discovered name', [[rolePath('missing'), '[model]\nname = "not_canonical"\n']], /uninspectable.*missing/],
  ['unowned block', [['AGENTS.md', `${start}\ntext\n<!-- BAKEFLOW:AGENT-POLICY:END -->\n`]], /missing managed block or install ownership/],
  ['broken block', [['AGENTS.md', `${start}\n`]], /invalid or ambiguous/],
  ['registered path alias', [
    [configPath, '[agents.other]\nconfig_file = "../special-role.toml"\n'],
    ['special-role.toml', `name = " ${roleId} "\n`],
  ], /role collision.*special-role/],
  ['absent registered name uses alias', [
    [configPath, `[agents.${roleId}]\nconfig_file = "special-role.toml"\n`],
    ['.codex/special-role.toml', 'description = "A role layer"\n'],
  ], /role collision/],
  ['blank registered name is not absent', [
    [configPath, '[agents.custom]\nconfig_file = "role.toml"\n'],
    ['.codex/role.toml', 'name = " "\n'],
  ], /uninspectable.*blank/],
  ['duplicate referenced name', [
    [configPath, '[agents.custom]\nconfig_file = "role.toml"\n'],
    ['.codex/role.toml', 'name = "first"\nname = "second"\n'],
  ], /uninspectable.*ambiguous/],
  ['missing registration path', [[configPath, '[agents.custom]\nconfig_file = "../missing.toml"\n']], /uninspectable.*missing/],
  ['unsupported registration path', [[configPath, "[agents.custom]\nconfig_file = '../role.toml'\n"]], /uninspectable.*TOML string/],
  ['inline registration syntax', [[configPath, 'agents = { review = { config_file = "role.toml" } }\n']], /uninspectable.*registration/],
];

for (const [label, entries, expected] of collisions) {
  test(`preflight rejects ${label} without tree changes`, async (t) => {
    const root = await fixture(t);
    for (const [file, contents] of entries) await write(root, file, contents);
    const baseline = await tree(root);
    await assert.rejects(reconcileAgentPolicy(root, desired()), expected);
    assert.deepEqual(await tree(root), baseline);
  });
}

test('declaring directories, TOML comments and multiline content preserve semantic identity', async (t) => {
  const root = await fixture(t);
  await write(root, configPath, '[agents.independent]\nconfig_file = "special-role.toml" # comment\n');
  await write(root, '.codex/special-role.toml', 'description = """\nname = "false_positive"\n"""\n[model]\nname = "nested"\n');
  await write(root, 'special-role.toml', `name = "${roleId}"\n`);
  await write(root, '.codex/agents/feff.toml', `name = "\\uFEFF${roleId}"\n`);
  const installed = await reconcileAgentPolicy(root, desired());
  assert.equal(installed.inventory.projectStatus, 'clear');
  assert.equal(installed.inventory.effectiveStatus, 'unverified');
  assert.deepEqual(installed.inventory.candidates.map(({ name }) => name), [`\uFEFF${roleId}`, 'independent']);
});

test('registered nested role is counted once, including a referenced layer without a name', async (t) => {
  const root = await fixture(t);
  const reference = '.codex/agents/nested/role.toml';
  await write(root, configPath, '[agents.independent]\nconfig_file = "agents/nested/role.toml"\n');
  await write(root, reference, 'description = "header fallback"\n');
  const installed = await reconcileAgentPolicy(root, desired());
  assert.deepEqual(installed.inventory.candidates.map(({ name, source }) => [name, source]), [['independent', 'config-file']]);
  await write(root, reference, 'name = " renamed "\n');
  assert.equal((await reconcileAgentPolicy(root, desired())).inventory.candidates.length, 2);
  await write(root, '.codex/agents/nested/other.toml', 'name = "renamed"\n');
  await assert.rejects(reconcileAgentPolicy(root, desired()), /role collision.*renamed/);
});

test('config references outside the project are read-only across install, transition and disable', async (t) => {
  const outer = await fixture(t);
  const root = path.join(outer, 'project');
  await write(outer, 'external.toml', 'name = "external"\n');
  await write(root, configPath, '[agents.external_alias]\nconfig_file = "../../external.toml"\n');
  const installed = await reconcileAgentPolicy(root, desired());
  assert.equal(installed.inventory.candidates[0].name, 'external');
  assert.equal(installed.inventory.candidates[0].reference, await fs.realpath(path.join(outer, 'external.toml')));
  await reconcileAgentPolicy(root, desired('updated', 2));
  await reconcileAgentPolicy(root, null);
  assert.equal(await read(outer, 'external.toml'), 'name = "external"\n');
});

test('owned collisions, symlinks and missing ownership fail closed', async (t) => {
  const root = await fixture(t);
  const outside = await fixture(t);
  await write(outside, 'safe.toml', 'name = "safe"\n');
  await write(root, '.codex/agents/keep', 'protected');
  const linked = path.join(root, rolePath(roleId));
  await fs.symlink(path.join(outside, 'safe.toml'), linked);
  await assert.rejects(reconcileAgentPolicy(root, desired()), /without symbolic links/);
  await fs.unlink(linked);
  await reconcileAgentPolicy(root, desired());
  await write(root, configPath, `[agents.alias]\nconfig_file = "agents/${roleId}.toml"\n`);
  const beforeRegistration = await tree(root);
  await assert.rejects(reconcileAgentPolicy(root, null), /owned role is also registered/);
  assert.deepEqual(await tree(root), beforeRegistration);
  await fs.unlink(path.join(root, configPath));

  await fs.appendFile(linked, 'edited');
  const changed = await tree(root);
  await assert.rejects(reconcileAgentPolicy(root, null), /owned role is missing or modified/);
  assert.deepEqual(await tree(root), changed);
  await fs.unlink(linked);
  const missing = await tree(root);
  await assert.rejects(reconcileAgentPolicy(root, desired()), /owned role is missing or modified/);
  assert.deepEqual(await tree(root), missing);
  await fs.unlink(path.join(root, statePath));
  await assert.rejects(reconcileAgentPolicy(root, desired()), /missing managed block or install ownership/);
  assert.equal(await read(outside, 'safe.toml'), 'name = "safe"\n');
});

test('rejects symbolic link in mutable directory paths', async (t) => {
  for (const dir of ['.engineering', '.codex', '.codex/agents']) {
    const root = await fixture(t);
    const outside = await fixture(t);
    await fs.mkdir(path.dirname(path.join(root, dir)), { recursive: true });
    await fs.symlink(outside, path.join(root, dir), 'dir');
    const before = await tree(root);
    await assert.rejects(reconcileAgentPolicy(root, desired()), /directory without symbolic links/);
    assert.deepEqual(await tree(root), before);
    assert.deepEqual(await tree(outside), []);
  }
});

test('handled precommit failures restore each original file and state byte-for-byte', async (t) => {
  const root = await fixture(t);
  const initial = desired('bakeflow', 1, ['test_scenario', 'review_general']);
  const next = desired('bakeflow', 2, ['analysis_root', 'review_general']);
  await write(root, 'AGENTS.md', 'Existing text\n');
  await reconcileAgentPolicy(root, initial);
  const baseline = await tree(root);
  const points = [
    ['after-lock'],
    ['after-journal'],
    ...[rolePath(roleId), rolePath('bakeflow_test_scenario'), 'AGENTS.md', statePath].map((file) => ['after-backup', file]),
    ...[rolePath(roleId), rolePath('bakeflow_analysis_root'), 'AGENTS.md', statePath].map((file) => ['after-temp', file]),
    ...[rolePath(roleId), rolePath('bakeflow_test_scenario'), rolePath('bakeflow_analysis_root')].map((file) => ['after-role', file]),
    ['after-agents', 'AGENTS.md'],
  ];
  for (const [phase, relative] of points) {
    await assert.rejects(reconcileAgentPolicy(root, next, {
      onCheckpoint(point, target) {
        if (point === phase && (!relative || relative === target)) throw new Error('injected precommit failure');
      },
    }), /injected precommit failure/);
    assert.deepEqual(await tree(root), baseline, `${phase} ${relative ?? ''}`);
  }
});

test('handled partial writes to a journal and role backup do not leave artifacts', async (t) => {
  const root = await fixture(t);
  await reconcileAgentPolicy(root, desired());
  const baseline = await tree(root);
  const originalOpen = fs.open;
  for (const suffix of [/install\.journal\.json.*\.new$/, /review_general\.toml.*\.old$/]) {
    const mock = t.mock.method(fs, 'open', async (file, flags, mode) => {
      const handle = await originalOpen(file, flags, mode);
      if (mode !== undefined && suffix.test(file)) {
        const writeFile = handle.writeFile.bind(handle);
        handle.writeFile = async (bytes) => {
          await writeFile(bytes.subarray(0, 1));
          throw new Error('injected partial write');
        };
      }
      return handle;
    });
    try {
      await assert.rejects(reconcileAgentPolicy(root, desired('bakeflow', 2)), /injected partial write/);
      assert.deepEqual(await tree(root), baseline);
    } finally {
      mock.mock.restore();
    }
  }
});

test('postcommit checkpoints preserve the installed state and retry only cleanup', async (t) => {
  for (const phase of ['after-state-commit', 'after-commit-marker', 'after-cleanup-artifact', 'before-journal-cleanup']) {
    const root = await fixture(t);
    await reconcileAgentPolicy(root, desired());
    const next = desired('bakeflow', 2);
    await assert.rejects(reconcileAgentPolicy(root, next, {
      onCheckpoint(point) {
        if (point === phase) throw new Error('injected committed cleanup failure');
      },
    }), /injected committed cleanup failure/);
    const installed = await state(root);
    assert.equal(installed.policyDigest, next.policyDigest);
    assert.deepEqual(await codes(root, next), ['committed-cleanup-pending', 'installed-current']);
    assert.equal((await reconcileAgentPolicy(root, next)).changed, false);
    assert.deepEqual(await state(root), installed);
    assert.deepEqual(await codes(root, next), ['installed-current']);
    await assert.rejects(read(root, journalPath), { code: 'ENOENT' });
  }
});

function launchInstaller(root, policy, args) {
  const script = `
    import { once } from 'node:events';
    import { reconcileAgentPolicy } from ${JSON.stringify(new URL('../src/agent-policy-install.js', import.meta.url).href)};
    const [root, json, phase, action] = process.argv.slice(1);
    try {
      await reconcileAgentPolicy(root, JSON.parse(json), {
        async onCheckpoint(point) {
          if (point !== phase) return;
          if (action === 'exit') process.exit(81);
          if (action === 'wait') {
            process.stdout.write('holding lock\\n');
            await once(process.stdin, 'data');
          }
        },
      });
    } catch (error) {
      console.error(error.message);
      process.exitCode = 1;
    }
  `;
  return spawn(process.execPath, ['--input-type=module', '-e', script, root, JSON.stringify(policy), ...args], {
    stdio: ['pipe', 'pipe', 'pipe'],
  });
}

async function crashAt(root, policy, phase) {
  const child = launchInstaller(root, policy, [phase, 'exit']);
  assert.deepEqual(await once(child, 'exit'), [81, null]);
}

test('process interruption before the commit rolls back after explicit stale lock removal', async (t) => {
  const root = await fixture(t);
  const initial = desired();
  await reconcileAgentPolicy(root, initial);
  const baseline = await tree(root);
  await crashAt(root, desired('different', 2), 'after-role');
  assert.deepEqual(await codes(root, initial), ['install-locked', 'interrupted-install']);
  const incomplete = await tree(root);
  await assert.rejects(reconcileAgentPolicy(root, initial), /install-locked/);
  assert.deepEqual(await tree(root), incomplete);
  await fs.unlink(path.join(root, lockPath));
  assert.equal((await reconcileAgentPolicy(root, initial)).changed, false);
  assert.deepEqual(await tree(root), baseline);
});

test('process interruption after disabled state commit finishes cleanup without reinstalling', async (t) => {
  const root = await fixture(t);
  await reconcileAgentPolicy(root, desired());
  await crashAt(root, null, 'after-state-commit');
  const disabled = await state(root);
  assert.equal(disabled.status, 'disabled');
  assert.deepEqual(await codes(root, null), ['install-locked', 'committed-cleanup-pending', 'disabled-clean']);
  await fs.unlink(path.join(root, lockPath));
  assert.equal((await reconcileAgentPolicy(root, null)).changed, false);
  assert.deepEqual(await state(root), disabled);
  await assert.rejects(read(root, rolePath(roleId)), { code: 'ENOENT' });
  await assert.rejects(read(root, journalPath), { code: 'ENOENT' });
});

test('exclusive lock blocks another installer process and preserves the held lock bytes', async (t) => {
  const root = await fixture(t);
  const first = launchInstaller(root, desired(), ['after-lock', 'wait']);
  t.after(() => first.kill());
  const firstExit = once(first, 'exit');
  assert.match(String((await once(first.stdout, 'data'))[0]), /holding lock/);
  const heldLock = await read(root, lockPath);
  const second = launchInstaller(root, desired('different', 2), []);
  const secondExit = once(second, 'exit');
  assert.match(String((await once(second.stderr, 'data'))[0]), /install-locked/);
  assert.deepEqual(await secondExit, [1, null]);
  assert.equal(await read(root, lockPath), heldLock);
  first.stdin.end('resume\n');
  assert.deepEqual(await firstExit, [0, null]);
  assert.equal((await state(root)).namespace, 'bakeflow');
});

test('invalid recovery metadata fails closed even when a later journal target is forged', async (t) => {
  const root = await fixture(t);
  const initial = desired();
  await reconcileAgentPolicy(root, initial);
  await write(root, configPath, '# never managed\n');
  await crashAt(root, desired('bakeflow', 2), 'after-role');
  await fs.unlink(path.join(root, lockPath));
  const journal = JSON.parse(await read(root, journalPath));
  journal.changes[0].relative = configPath;
  await write(root, journalPath, JSON.stringify(journal));
  const baseline = await tree(root);
  assert.deepEqual(await codes(root, initial), ['installation-invalid']);
  await assert.rejects(reconcileAgentPolicy(root, initial), /outside the transaction ownership set/);
  assert.deepEqual(await tree(root), baseline);
});

test('invalid disabled ownership state cannot smuggle mutable installation paths', async (t) => {
  const root = await fixture(t);
  await reconcileAgentPolicy(root, null);
  await write(root, configPath, '# never managed\n');
  const disabled = await state(root);
  disabled.installedPaths = { [configPath]: 'f'.repeat(64) };
  await write(root, statePath, JSON.stringify(disabled));
  const baseline = await tree(root);
  await assert.rejects(reconcileAgentPolicy(root, null), /invalid disabled tombstone/);
  assert.deepEqual(await tree(root), baseline);
});

test('AC-3 interrupted mode switches restore the previous roles and managed block', async (t) => {
  const root = await fixture(t);
  const external = { ...desired('bakeflow', 2, []), mode: 'external' };
  await reconcileAgentPolicy(root, external);
  for (const next of [desired(), external]) {
    const before = await tree(root);
    await assert.rejects(reconcileAgentPolicy(root, next, {
      onCheckpoint(point) {
        if (point === 'after-role') throw new Error('interrupted mode switch');
      },
    }), /interrupted mode switch/);
    assert.deepEqual(await tree(root), before);
    await reconcileAgentPolicy(root, next);
  }
  await reconcileAgentPolicy(root, null);
  assert.equal((await state(root)).status, 'disabled');
  await assert.rejects(read(root, 'AGENTS.md'), { code: 'ENOENT' });
});
