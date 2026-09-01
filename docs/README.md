# Bakeflow Documentation Map

This directory contains two kinds of documentation.

First, it contains package documentation for `@bakerleebb/bakeflow`: CLI usage, built-in skills, and the design intent behind the package.

Second, it contains context directories that adopting projects can fill with their own architecture, ADRs, design-system notes, and feature specs. These directories are not meant to force identical decisions across projects. They give shared skills stable places to read project-specific context.

## Package Documentation

- [Usage](USAGE.md): `npx`, `setup`, `sync`, `prepare`, and `doctor`
- [Korean usage](USAGE.ko.md): Korean usage guide
- [Korean skill guide](SKILLS.ko.md): built-in skill purposes, workflows, and anti-patterns
- [Architecture note](../engineering-skills-architecture.md): package design background and implementation direction

## Adopting Project Context

The default manifest uses these locations for project context:

```text
docs/architecture     architecture, boundaries, dependency direction
docs/adr              architecture decision records
docs/design-system    design system, UI rules, interaction standards
docs/specs            feature specs, acceptance criteria, product requirements
```

These documents hold project-specific details. Promote only repeated, validated rules back into shared Bakeflow skills.

## Agent Reading Order

1. Read `.engineering/generated/context.md` or `.engineering/generated/claude-context.md` first.
2. Open only the skills relevant to the current task.
3. Open only the project context documents required by those skills.
4. Report any mismatch between code, docs, ADRs, and specs.

This keeps the shared skill structure consistent while preserving project-specific judgment in each adopting repository.
