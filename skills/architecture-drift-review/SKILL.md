# Architecture Drift Review

## Objective

Detect implementation drift from the project's documented architecture before it becomes the new accidental standard.

## Project Scope

Confirm the target project root and its own `engineering.yaml`, then read its generated context index if present and open the relevant source documents. The index is a locator, not the specification. If configuration or the index is absent/stale, report that limit and use local evidence; do not inherit a sibling project's configuration or install dependencies implicitly. When work moves to another root, identify its skill setup and document owners anew. Apply only relevant skills; briefly explain skipped ADR/diagram work when it might otherwise be expected.

## Workflow

1. Use the project scope and source documents established above.
2. Identify the documented architecture, ADRs, ownership boundaries, and dependency direction that apply to the changed files.
3. Inspect the implementation for new imports, layers, components, data flow, build steps, or generated files that alter those boundaries.
4. Classify each drift as intended, accidental, undocumented, or harmless.
5. For intended drift, check current specs and architecture descriptions as well as ADR relationships (full replacement, partial amendment, or supplement). Trace changes to storage, communication, and recording ownership. Keep past decisions as labeled history. A decision record is needed for material choices, not every harmless change.
6. For accidental drift, recommend the smallest code change that restores the documented boundary.
7. Report findings by risk, with concrete file references and the violated rule or missing decision record. Record affected documents as updated, retained (reason), marked historical, or unresolved; do not call intended drift reconciled while contradictory current claims remain.

## Evidence and Completion

Keep a compact record in the task result or an existing project work record: project/change identifier, skill/version from `skill.yaml` (or unknown), inspected paths, findings/artifacts, checks and results, and remaining gaps. Separate observed facts from causal hypotheses and proposed repairs. Label agent-applied work as self-reported; cite runtime-observed invocation only when a runtime record exists. Installation or reading a skill does not prove prior execution; never infer usage rates or backfill history. Separate implementation, documentation, and verification status, including untested device/service behavior. Use relative paths where practical; omit secrets, personal data, and conversation dumps. No separate log file is required for a small task.

## Anti Patterns

- Calling every difference a drift without tying it to a documented boundary.
- Blocking intentional architecture evolution instead of asking for a recorded decision.
- Fixing symptoms while leaving the dependency direction or ownership problem intact.
- Introducing a new abstraction when reuse or deletion would repair the drift.
