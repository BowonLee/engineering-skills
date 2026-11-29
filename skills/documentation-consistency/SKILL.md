# Documentation Consistency

## Objective

Keep project documentation, architecture notes, ADRs, design-system notes, and implementation behavior aligned.

## Project Scope

Confirm the target project root and its own `engineering.yaml`, then read its generated context index if present and open the relevant source documents. The index is a locator, not the specification. If configuration or the index is absent/stale, report that limit and use local evidence; do not inherit a sibling project's configuration or install dependencies implicitly. When work moves to another root, identify its skill setup and document owners anew. Apply only relevant skills; briefly explain skipped ADR/diagram work when it might otherwise be expected.

## Workflow

1. Use the project scope and source documents established above.
2. Classify changes to behavior, storage, communication, UI, and build boundaries. Search source documentation beyond the diff for both old and new behavior names, APIs, data fields, and decision terms; include root summaries, specs, ADRs, contracts, and verification notes where relevant.
3. Compare those claims with the current code, generated artifacts, tests, and user-facing behavior.
4. Separate stale current claims, intentional historical records, unimplemented proposals, and missing implementation. Do not infer intended behavior solely from code. Cite both sides of each conflict.
5. Check whether new behavior needs an ADR, architecture note, design-system note, or feature spec update.
6. Report concrete mismatches with file references and the smallest repair: update docs, update code, or write a new decision record. For each affected document, record updated, retained (reason), marked historical, or unresolved. A changed file list does not prove consistency; disclose search scope and unchecked documents.

## Evidence and Completion

Keep a compact record in the task result or an existing project work record: project/change identifier, skill/version from `skill.yaml` (or unknown), inspected paths, findings/artifacts, checks and results, and remaining gaps. Separate observed facts from causal hypotheses and proposed repairs. Label agent-applied work as self-reported; cite runtime-observed invocation only when a runtime record exists. Installation or reading a skill does not prove prior execution; never infer usage rates or backfill history. Separate implementation, documentation, and verification status, including untested device/service behavior. Use relative paths where practical; omit secrets, personal data, and conversation dumps. No separate log file is required for a small task.

## Anti Patterns

- Treating documentation as correct without checking the implementation.
- Updating docs to match accidental behavior without checking whether the behavior is intended.
- Creating broad documentation rewrites when a focused ADR or note would be enough.
- Letting generated context replace source project documentation.
