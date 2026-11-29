# Implementation Guidelines

## Objective

Implement changes in a way that respects the current project's architecture, documented decisions, dependency boundaries, and verification expectations.

## Project Scope

Confirm the target project root and its own `engineering.yaml`, then read its generated context index if present and open the relevant source documents. The index is a locator, not the specification. If configuration or the index is absent/stale, report that limit and use local evidence; do not inherit a sibling project's configuration or install dependencies implicitly. When work moves to another root, identify its skill setup and document owners anew. Apply only relevant skills; briefly explain skipped ADR/diagram work when it might otherwise be expected.

## Workflow

1. Use the project scope and source documents established above.
2. Inspect project architecture and relevant ADRs before changing behavior.
3. Reuse existing modules, utilities, and patterns before introducing new abstractions.
4. Keep dependency direction consistent with the documented architecture.
5. Keep changes small enough to review and verify.
6. Find existing documents describing the changed behavior, including old terminology outside changed files. Check behavior, storage, communication, UI, and build impacts; record each affected document as updated, retained (reason), marked historical, or unresolved. Resolve decision relationships when architecture changes; skip routine ADRs with a brief reason.
7. Add or update focused tests for changed behavior, then run the smallest validation that proves the change. Report implementation, document reconciliation, and validation separately; an unresolved document remains outstanding even if the build passes.

## Evidence and Completion

Keep a compact record in the task result or an existing project work record: project/change identifier, skill/version from `skill.yaml` (or unknown), inspected paths, findings/artifacts, checks and results, and remaining gaps. Separate observed facts from causal hypotheses and proposed repairs. Label agent-applied work as self-reported; cite runtime-observed invocation only when a runtime record exists. Installation or reading a skill does not prove prior execution; never infer usage rates or backfill history. Separate implementation, documentation, and verification status, including untested device/service behavior. Use relative paths where practical; omit secrets, personal data, and conversation dumps. No separate log file is required for a small task.

## Anti Patterns

- Creating new layers without checking existing architecture.
- Copying common logic instead of reusing established utilities.
- Treating generated context as source-of-truth project documentation.
- Skipping verification when behavior changed.
