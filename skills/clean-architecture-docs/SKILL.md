# Clean Architecture Docs

## Objective

Verify that the project follows its documented architecture and that documentation explains its logical core, feature, and subdomain boundaries, in central sections or separate documents as appropriate.

## Project Scope

Confirm the target project root and its own `engineering.yaml`, then read its generated context index if present and open the relevant source documents. The index is a locator, not the specification. If configuration or the index is absent/stale, report that limit and use local evidence; do not inherit a sibling project's configuration or install dependencies implicitly. When work moves to another root, identify its skill setup and document owners anew. Apply only relevant skills; briefly explain skipped ADR/diagram work when it might otherwise be expected.

## Workflow

1. Use the project scope and source documents established above.
2. Identify the project's documented architecture roots, such as core, feature, module, domain, application, infrastructure, presentation, or adapter directories.
3. Map the codebase's logical boundaries before judging path names. Do not assume every project literally uses `core/` and `feature/`.
4. Check that project documentation has matching context for the same logical boundaries.
5. For each changed feature, module, or subdomain, verify that its documentation exists or that the architecture docs explain why it is intentionally undocumented.
6. Check dependency direction against the documented Clean Architecture rule for that project.
7. In small projects, accept a central architecture document when it clearly covers the relevant responsibilities, boundaries, and dependency direction; do not require one docs folder per code folder.
8. Classify gaps as missing code boundary, missing documentation boundary, stale documentation, or intentional architecture variation.
9. Report concrete gaps with code path, expected documentation path or central section, relevant rule, and the smallest repair.

## Boundary Mapping

Prefer the project's own terminology. Common mappings include:

```text
code/core             -> docs/core
code/feature/<name>   -> docs/feature/<name>
src/domain            -> docs/domain
src/application       -> docs/application
src/infrastructure    -> docs/infrastructure
modules/<name>        -> docs/modules/<name>
packages/<name>       -> docs/packages/<name>
```

If the project uses a different layout, map the logical role rather than forcing these names.

## Review Questions

- What is the stable inner policy layer?
- What is the feature, module, or subdomain boundary?
- Which outer layers depend on inner layers?
- Does a matching docs path explain each important boundary?
- If documentation is centralized, does it still explain the important boundary, owner, and dependency direction?
- Did the change create, remove, split, or merge a boundary?
- If a boundary changed, is there an ADR or architecture note?

## Evidence and Completion

Keep a compact record in the task result or an existing project work record: project/change identifier, skill/version from `skill.yaml` (or unknown), inspected paths, findings/artifacts, checks and results, and remaining gaps. Separate observed facts from causal hypotheses and proposed repairs. Label agent-applied work as self-reported; cite runtime-observed invocation only when a runtime record exists. Installation or reading a skill does not prove prior execution; never infer usage rates or backfill history. Separate implementation, documentation, and verification status, including untested device/service behavior. Use relative paths where practical; omit secrets, personal data, and conversation dumps. No separate log file is required for a small task.

## Anti Patterns

- Forcing `core/` and `feature/` directory names onto projects that use equivalent Clean Architecture terms.
- Creating docs folders that mirror files mechanically without explaining architectural responsibility.
- Judging architecture documentation by document count, heading count, or folder count instead of missing responsibility and boundary meaning.
- Treating missing docs as harmless when a new feature, module, subdomain, or dependency direction was introduced.
- Updating documentation to match accidental architecture drift without recording the decision.
