# Bakeflow

Reusable engineering skill baking and context management for AI coding agents.

English | [한국어](README.ko.md)

Bakeflow is a manifest-driven CLI for managing shared engineering direction across different languages, frameworks, and product surfaces. It packages reusable skills for implementation, review, architecture drift, documentation consistency, and spec-to-implementation alignment, then prepares agent-readable project context for Codex and Claude Code.

"Consistent" does not mean "identical." Bakeflow provides abstract shared skill structure; each adopting project applies and evolves those skills against its own architecture, ADRs, design system, and feature specs.

For the documentation map, read [docs/README.md](docs/README.md). For practical setup and day-to-day usage, read [docs/USAGE.md](docs/USAGE.md). Korean documentation is available at [README.ko.md](README.ko.md), [docs/README.ko.md](docs/README.ko.md), [docs/USAGE.ko.md](docs/USAGE.ko.md), and [docs/SKILLS.ko.md](docs/SKILLS.ko.md).

## Quick Start

Set up Codex project skills:

```bash
npx --yes @bakerleebb/bakeflow setup --codex
```

Set up Claude Code project skills:

```bash
npx --yes @bakerleebb/bakeflow setup --claude
```

Set up both:

```bash
npx --yes @bakerleebb/bakeflow setup all
```

Verify the published package:

```bash
npm view @bakerleebb/bakeflow version
npx --yes @bakerleebb/bakeflow --help
```

CLI `0.1.8`, containing bundled skills `0.1.1`, was published on 2026-11-29. To reproduce this release, use `npx --yes @bakerleebb/bakeflow@0.1.8 setup --codex`. An unversioned npx command resolves the published package; it does not use edits in this checkout. See the [release record](docs/NPM-RELEASE.ko.md).

## Current Scope

Implemented:

- `engineering.yaml` manifest
- Local skill registry under `skills/`
- Project-local cache under `.engineering/cache` unless `ENGINEERING_HOME` is set
- One-command npx setup with `bakeflow setup --codex` or `bakeflow setup --claude`
- Read-only repository discovery with `bakeflow init --discover`
- `bakeflow sync`
- `bakeflow prepare codex`
- Project-local Codex skill install with `bakeflow prepare codex --install-skills`
- Claude Code skill install with `bakeflow prepare claude`
- `bakeflow doctor`
- Codex context index at `.engineering/generated/context.md`
- Claude context index at `.engineering/generated/claude-context.md`
- Default cross-project skills for implementation, review, documentation consistency, architecture drift, and spec-to-implementation review

Deferred:

- Git registry resolution
- `bakeflow init`
- `engineering.lock`
- Skill dependency resolution
- Project extensions and initialization interviews
- Additional adapters

## Installation

Install as a global CLI package:

```bash
npm install -g @bakerleebb/bakeflow
bakeflow --help
```

Run directly with npx in any project:

```bash
npx --yes @bakerleebb/bakeflow setup --codex
npx --yes @bakerleebb/bakeflow setup --claude
```

Install directly from GitHub:

```bash
npm install -g git+ssh://git@github.com/BowonLee/engineering-skills.git
bakeflow --help
```

For local development:

```bash
npm install
```

Run the CLI from this repository:

```bash
npm run bakeflow -- --help
```

Or link it locally:

```bash
npm link
bakeflow --help
```

## Manifest

`engineering.yaml` declares the skills a project uses and the project context paths an agent should inspect.

```yaml
version: 1

registry:
  type: local
  path: .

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

## Default Skills

Bakeflow's bundled skills target engineering concerns that appear across many projects:

- `feature-design`: turn requests and specs into implementation-ready feature design.
- `architecture-design`: design system, module, or feature architecture through evidence-backed options.
- `adr-authoring`: capture architecture decisions, alternatives, consequences, and verification.
- `system-diagram`: express architecture and flows as Mermaid or C4-style diagrams.
- `implementation-guidelines`: implement changes while respecting architecture, ADRs, and verification expectations.
- `clean-architecture-docs`: verify Clean Architecture boundaries and code-to-docs directory mapping.
- `code-review`: review changes against architecture, documentation, tests, and behavioral risk.
- `documentation-consistency`: keep docs, ADRs, design-system notes, and behavior aligned.
- `architecture-drift-review`: detect drift from documented architecture, dependency direction, and ownership boundaries.
- `spec-to-implementation-review`: compare specs, acceptance criteria, tests, and implementation behavior.

## Project Evolution Model

When `engineering.yaml` is absent, setup copies the bundled skills to `.engineering/registry/skills`. With an existing manifest it uses the declared registry, which can also point at an installed npm package or a checkout. Treat copied skills as a starting point:

1. Apply the bundled common skills.
2. Start at the installed `docs/README.md` and use `docs/document-guide.md` to document shared procedures and product features.
3. Record project-specific rules locally first.
4. Promote only repeated, generalized rules back into shared skills.
5. Keep non-general rules in project context.

Rerunning `bakeflow setup` in an existing project reuses its current `engineering.yaml` and local registry. It does not replace customized project skills with newer bundled source. To test this checkout's local bundled skills from another project without discarding project configuration, point that project's manifest at the real checkout root and pin the wanted versions:

```yaml
registry:
  type: local
  path: /absolute/path/to/engineering-skills

skills:
  implementation-guidelines: 0.1.1
  documentation-consistency: 0.1.1
```

Then run `bakeflow sync` and `bakeflow prepare codex --install-skills` or `bakeflow prepare claude` from that project. A manifest has one registry root; if the project declares custom skills that do not exist in this checkout, keep the project registry and copy or merge only the wanted shared skill folders and `skill.yaml` metadata into that registry.

## Commands

Set up a project for Codex in one command:

```bash
npx --yes @bakerleebb/bakeflow setup --codex
```

Set up a project for Claude Code in one command:

```bash
npx --yes @bakerleebb/bakeflow setup --claude
```

Set up both adapters:

```bash
npx --yes @bakerleebb/bakeflow setup all
```

Inspect the current project without changing files:

```bash
npm run bakeflow -- init --discover
```

Sync declared skills into the shared cache:

```bash
npm run bakeflow -- sync
```

Prepare Codex context for the current project:

```bash
npm run bakeflow -- prepare codex
```

Also install project-local Codex native skills:

```bash
npm run bakeflow -- prepare codex --install-skills
```

Check manifest, skill metadata, cache, generated context, and context paths:

```bash
npm run bakeflow -- doctor
```

## Package Contents

The npm package includes:

- CLI source under `src/`
- built-in engineering skills under `skills/`
- JSON schemas under `schemas/`
- English documentation: `README.md`, `docs/README.md`, `docs/USAGE.md`
- Korean documentation: `README.ko.md`, `docs/README.ko.md`, `docs/USAGE.ko.md`, `docs/SKILLS.ko.md`
- Documentation blueprints under `docs/blueprints/`: four guide/index files and nine templates, installed only when the destination is missing
- architecture note: `engineering-skills-architecture.md`

Use another project root:

Replace `/path/to/project` with the real absolute or relative path to the target project.

```bash
npm run bakeflow -- --project /path/to/project init --discover
npm run bakeflow -- --project /path/to/project sync
npm run bakeflow -- --project /path/to/project prepare codex
npm run bakeflow -- --project /path/to/project doctor
```

## Generated Output

`bakeflow prepare codex` creates:

```text
.engineering/generated/
├── context.md
└── skills/
    ├── code-review -> ../../cache/code-review/0.1.1
    └── implementation-guidelines -> ../../cache/implementation-guidelines/0.1.1
```

Setup adds cache, copied registry, generated context and adapter skill directories to `.gitignore`; it does not ignore `AGENTS.md` or `.claude/CLAUDE.md`. Standalone prepare does not update ignore rules. Agents should read `.engineering/generated/context.md` first, then open only the relevant skill and project context files for the current task.

`bakeflow prepare claude` creates:

```text
.engineering/generated/claude-context.md
.claude/
├── CLAUDE.md
└── skills/
    ├── code-review/
    └── implementation-guidelines/
```

## Skill Format

Each skill has:

```text
skills/<name>/
├── skill.yaml
└── SKILL.md
```

`skill.yaml`:

```yaml
name: code-review
version: 0.1.1
description: >
  Review implementation changes for architecture and quality risks.
tags:
  - review
project_context:
  recommended:
    - architecture
```

## Validation

```bash
npm test
npm run pack:check
```

## Shared design context (0.1.10)

Both adapters share document references and source snapshots. Doctor detects stale or divergent references. See [shared design context](docs/shared-design-context.md) for installation boundaries, handoff, and verification limits.
