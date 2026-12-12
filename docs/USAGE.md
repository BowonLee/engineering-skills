# Bakeflow Usage

[Documentation map](README.md) | English | [한국어](USAGE.ko.md)

This guide explains how to use the `bakeflow` CLI in this repository and how to apply the shared skills to another project.

## Concepts

The tool uses this flow:

```text
engineering.yaml
  -> bakeflow sync
  -> .engineering/cache
  -> bakeflow prepare codex
  -> .engineering/generated/context.md
  -> optional .codex/skills install
  -> Codex reads the generated context and relevant skills
```

`engineering.yaml` is the project manifest. It declares which shared skills the project uses and where project-specific context lives.

Bakeflow is meant to keep engineering review structure consistent without forcing every project to be identical. Shared skills provide the reusable abstraction; project docs and local skills carry project-specific detail.

Always confirm the target project root before applying Bakeflow output. A project with no `engineering.yaml` or generated context is not configured for Bakeflow; report that state and use local evidence instead of inheriting a sibling project's setup.

The CLI cache defaults to the current project's `.engineering/cache`:

```text
.engineering/cache
```

You can override it with `ENGINEERING_HOME` when you intentionally want a shared cache:

```bash
ENGINEERING_HOME=/tmp/engineering npm run bakeflow -- sync
```

Generated project files are written under:

```text
.engineering/generated/
```

Generated files are intentionally ignored by Git.

## One-Command npx Setup

From any project root, run:

```bash
npx --yes @bakerleebb/bakeflow setup --codex
```

This command:

- creates `engineering.yaml` if it does not already exist
- copies the bundled skill registry into `.engineering/registry` only when creating a missing manifest
- uses `.engineering/cache` as the project-local cache
- installs `docs/README.md`, `docs/document-guide.md`, `docs/development-workflow.md`, `docs/korean-writing.md`, and eight Markdown templates under `docs/templates/`
- preserves existing files at these paths and preserves existing manifests, including when setup is run again
- runs `bakeflow sync`
- runs `bakeflow prepare codex --install-skills`
- runs `bakeflow doctor`
- updates `.gitignore` with generated/cache paths
- when installing Codex skills, adds a workflow directive to `AGENTS.md` if `docs/development-workflow.md` exists

Setup does not inspect application behavior or rewrite existing project documentation. The agent must compare the code and existing documents, then apply the installed guides. `core/` and `feature/` are suggested organization options, not folders that setup creates automatically.

For Claude Code:

```bash
npx --yes @bakerleebb/bakeflow setup --claude
```

For both Codex and Claude Code:

```bash
npx --yes @bakerleebb/bakeflow setup all
```

Verify the package before setup:

```bash
npm view @bakerleebb/bakeflow version
npx --yes @bakerleebb/bakeflow --help
```

CLI `0.1.8` with bundled skills `0.1.1` was published on 2026-11-29. Pin `@bakerleebb/bakeflow@0.1.8` to reproduce it. Unversioned npx uses the npm package, not local checkout edits.

A fresh `setup all` with the default cache location creates the following adapter files. The registry is copied only when the manifest is absent; Codex-only or Claude-only setup creates only its selected adapter context:

```text
.engineering/
├── cache/
├── generated/
│   ├── context.md
│   ├── claude-context.md
│   └── skills/
└── registry/
    └── skills/

.codex/
└── skills/

.claude/
├── CLAUDE.md
└── skills/
```

## Use This Repository

Install as a global CLI package:

```bash
npm install -g @bakerleebb/bakeflow
```

Install directly from GitHub:

```bash
npm install -g git+ssh://git@github.com/BowonLee/engineering-skills.git
```

After a global install, use:

```bash
bakeflow --help
bakeflow setup --codex
bakeflow setup --claude
bakeflow init --discover
bakeflow sync
bakeflow prepare codex
bakeflow prepare claude
bakeflow doctor
```

For local development, install dependencies:

```bash
npm install
```

Inspect the repository without changing files:

```bash
npm run bakeflow -- init --discover
```

Sync skills into the shared cache:

```bash
npm run bakeflow -- sync
```

Prepare Codex context:

```bash
npm run bakeflow -- prepare codex
```

Install project-local Codex native skills:

```bash
npm run bakeflow -- prepare codex --install-skills
```

Check the setup:

```bash
npm run bakeflow -- doctor
```

For this repository with ten skills, Codex installation, and eight context entries, the 2026-11-29 result is:

```text
Results: 51 passed, 0 warnings, 0 failed
```

The count depends on the manifest and installed adapter artifacts; it is not a fixed success threshold. The CLI exits nonzero for failures, but warnings alone still exit zero. Doctor checks configuration and file presence, not document meaning or complete installed-skill integrity.

Run tests:

```bash
npm test
npm run pack:check
```

## Bundled Skills

Bundled skill metadata is versioned independently from the CLI package. The current bundled skill set is `0.1.1`.

```text
feature-design                 implementation-ready feature design
architecture-design            system, module, and feature architecture design
adr-authoring                  architecture decision records
system-diagram                 Mermaid/C4-style architecture diagrams
implementation-guidelines       implementation direction, architecture, verification
clean-architecture-docs         Clean Architecture and code-to-docs structure mapping
code-review                     review against behavior, architecture, docs, tests
documentation-consistency       documentation and implementation alignment
architecture-drift-review       architecture drift and boundary review
spec-to-implementation-review   spec, test, and implementation alignment
```

Project-specific rules should live first in the adopting project's context docs or local skills. Promote only repeated, generalized rules back into shared skills.

Installing or reading a skill is not evidence that it was invoked for a past task. Treat runtime-observed invocation, agent self-report, changed files, and generated context as different evidence levels.

## Published Package Check

The package is intended to be inspectable from npm:

```bash
npm view @bakerleebb/bakeflow name version bin files --json
npm pack @bakerleebb/bakeflow --dry-run
```

The package should include both English and Korean documentation, the CLI source, schemas, and bundled skills.

## Use From Another Project

In the target project, create `engineering.yaml`:

```yaml
version: 1

registry:
  type: local
  path: /absolute/path/to/engineering-skills

skills:
  feature-design: 0.1.1
  architecture-design: 0.1.1
  adr-authoring: 0.1.1
  system-diagram: 0.1.1
  implementation-guidelines: 0.1.1
  clean-architecture-docs: 0.1.1
  code-review: 0.1.1
  documentation-consistency: 0.1.1
  architecture-drift-review: 0.1.1
  spec-to-implementation-review: 0.1.1

context:
  architecture: ./docs/architecture
  adr: ./docs/adr
  design_system: ./docs/design-system
  specs: ./docs/specs
```

From this repository, run against the target project:

Replace `/path/to/project` with the real absolute or relative path to the target project.

```bash
npm run bakeflow -- --project /path/to/project init --discover
npm run bakeflow -- --project /path/to/project sync
npm run bakeflow -- --project /path/to/project prepare codex
npm run bakeflow -- --project /path/to/project prepare codex --install-skills
npm run bakeflow -- --project /path/to/project doctor
```

Or run the CLI file directly from the target project. Replace `/absolute/path/to/engineering-skills` with the real checkout path:

```bash
node /absolute/path/to/engineering-skills/src/cli.js init --discover
node /absolute/path/to/engineering-skills/src/cli.js sync
node /absolute/path/to/engineering-skills/src/cli.js prepare codex
node /absolute/path/to/engineering-skills/src/cli.js prepare codex --install-skills
node /absolute/path/to/engineering-skills/src/cli.js doctor
```

## Codex Workflow

Before asking Codex to work on a target project, run:

Replace `/path/to/project` with the real absolute or relative path to the target project.

```bash
npm run bakeflow -- --project /path/to/project sync
npm run bakeflow -- --project /path/to/project prepare codex
```

If you want Codex to discover the skills as project-local native skills, run:

```bash
npm run bakeflow -- --project /path/to/project prepare codex --install-skills
```

Then instruct Codex:

```text
Read .engineering/generated/context.md first. Open only the relevant generated skill and project context files for this task.
```

Codex should use:

- `.engineering/generated/context.md` as the index
- `.engineering/generated/skills/<skill>/SKILL.md` for shared engineering rules
- `.codex/skills/<skill>/SKILL.md` when `--install-skills` was used
- the project context paths declared in `engineering.yaml`

Skill selection is task-driven. Not every task should run all bundled skills: small parameter or copy changes may only need implementation and targeted consistency checks, while material storage, communication, ownership, UI, or build-boundary changes usually need broader docs, ADR, drift, and verification review.

For completion reports, separate implementation, documentation, and validation. For each impacted document, state whether it was updated, retained with a reason, marked historical, or left unresolved. Keep device, simulator, and external-service validation separate; a passing build does not prove physical-device or service behavior. Bakeflow does not currently add telemetry, semantic adequacy scoring, or automatic proof that headings imply meaningful coverage.

## Updating Existing Projects to Local Skill Changes

`bakeflow setup` preserves an existing `engineering.yaml` and project-local `.engineering/registry`; rerunning setup does not upgrade copied skill source or discard project-specific changes.

To test unpublished edits in this checkout from another project:

1. Review any project-local edits under `.engineering/registry/skills`.
2. Point that project's `engineering.yaml` at the real checkout root.
3. Pin only the skills you want to update to `0.1.1`.
4. Run `bakeflow sync`.
5. Run `bakeflow prepare codex --install-skills` or `bakeflow prepare claude`.

Example:

```yaml
registry:
  type: local
  path: /absolute/path/to/engineering-skills

skills:
  implementation-guidelines: 0.1.1
  documentation-consistency: 0.1.1
  architecture-drift-review: 0.1.1
```

Do not delete project-specific skills or config just to receive shared updates. A manifest has one registry root; if custom declared skills do not exist in this checkout, keep the project registry and copy or merge only the wanted shared skill folders and `skill.yaml` metadata there.

## Command Reference

### `bakeflow setup --codex`

Bootstraps and verifies a project for Codex in one command.

```bash
npx --yes @bakerleebb/bakeflow setup --codex
```

If `engineering.yaml` is missing, Bakeflow creates a default manifest and project-local skill registry under `.engineering/registry`. If the manifest already exists, Bakeflow uses it as-is.

### `bakeflow setup --claude`

Bootstraps and verifies a project for Claude Code in one command.

```bash
npx --yes @bakerleebb/bakeflow setup --claude
```

This creates `.engineering/generated/claude-context.md`, installs project skills under `.claude/skills/`, and creates or updates `.claude/CLAUDE.md` with a Bakeflow instruction block. Claude Code loads project instructions from `CLAUDE.md` or `.claude/CLAUDE.md`, and project skills from `.claude/skills/<skill-name>/SKILL.md`.

To set up both adapters:

```bash
npx --yes @bakerleebb/bakeflow setup all
```

### `bakeflow init --discover`

Reads the project structure and reports observed paths, discovered skills, and unknown context. It does not write files.

```bash
npm run bakeflow -- init --discover
```

### `bakeflow sync`

Reads `engineering.yaml`, validates declared skills, and copies them into the shared cache.

```bash
npm run bakeflow -- sync
```

### `bakeflow prepare codex`

Links cached skills into `.engineering/generated/skills` and creates `.engineering/generated/context.md`.

```bash
npm run bakeflow -- prepare codex
```

With `--install-skills`, it also copies skills into project-local `.codex/skills`.

```bash
npm run bakeflow -- prepare codex --install-skills
```

### `bakeflow prepare claude`

Installs cached skills into `.claude/skills`, creates `.engineering/generated/claude-context.md`, and writes a managed Bakeflow block into `.claude/CLAUDE.md`.

```bash
npm run bakeflow -- prepare claude
```

### `bakeflow doctor`

Checks manifest validity, skill metadata, cache state, generated context, generated skill links, and project context paths.

```bash
npm run bakeflow -- doctor
```

## Current Limits

The v0.1 CLI supports only:

- local registry: `registry.type: local`
- Codex adapter: `bakeflow prepare codex`
- project-local Codex skill install: `bakeflow prepare codex --install-skills`
- Claude Code adapter: `bakeflow prepare claude`
- explicit manifest skills

Not yet implemented:

- Git registry resolution
- `engineering.lock`
- composite skill resolution
- project extensions under `.engineering/overrides`
- interactive `bakeflow init --configure`
- `bakeflow apply`
- adapters for OMC and OMX

## Use the installed npm package as the registry

For projects without customized skill source, run `npm install --save-dev --save-exact @bakerleebb/bakeflow@0.1.8`, point `registry.path` at `./node_modules/@bakerleebb/bakeflow`, and pin the selected skills to `0.1.1`. Run `npx bakeflow setup codex` or `npx bakeflow setup all`. Reproduce the setup with `npm ci` followed by that setup command. An old `.engineering/registry` directory is not deleted, but is unused when the manifest points elsewhere. Keep customized skills in a single maintained registry instead of discarding them.

## Repeated commands and failure behavior

- `sync` replaces the selected cache directories after checking source names and versions. Both adapter installation commands replace the selected installed skill directories. Do not edit those copies as the source of truth.
- Removing a skill from the manifest does not remove its old cache or installed directory. Generated indexes list the current selection; stale directories can remain.
- Existing documentation, including previously installed guide/template files, is not overwritten by setup.
- Setup installs docs, creates a default manifest only if absent, updates ignore rules, parses/validates the manifest, syncs, prepares adapters, then runs doctor. It does not roll back earlier writes after a later failure.
- `ENGINEERING_HOME` changes the cache location only. Generated contexts and adapter copies stay inside the target project. Without `--project`, CLI commands use the working directory and do not search parent directories.
- Doctor accepts either adapter context, and treats an entirely absent `.codex/skills` directory as an optional installation rather than a failure. It does not compare cache/installed contents or installed versions, resolve generated link targets, fully inspect Claude installations, validate document meaning, or prove skill invocation. Verify those separately; see the [documentation verification record](verification.md).

If the manifest is missing but `.engineering/registry/skills` already exists, default setup replaces that directory with bundled skills before creating the manifest. Preserve customized source and restore its manifest before running setup. `AGENTS.md` and `.claude/CLAUDE.md` are not added to `.gitignore` by setup; only cache, copied registry, generated contexts, and adapter skill directories are ignored.
