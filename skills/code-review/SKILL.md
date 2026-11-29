# Code Review

## Objective

Review code changes against project architecture, documented decisions, quality expectations, and verification evidence.

## Project Scope

Confirm the target project root and its own `engineering.yaml`, then read its generated context index if present and open the relevant source documents. The index is a locator, not the specification. If configuration or the index is absent/stale, report that limit and use local evidence; do not inherit a sibling project's configuration or install dependencies implicitly. When work moves to another root, identify its skill setup and document owners anew. Apply only relevant skills; briefly explain skipped ADR/diagram work when it might otherwise be expected.

## Workflow

1. Identify the changed behavior and touched boundaries.
2. Check whether the implementation follows existing architecture and dependency rules.
3. Check whether existing components, utilities, and patterns were reused appropriately.
4. Verify that tests cover the changed behavior and likely regressions.
5. Read relevant specs, ADRs, and verification notes, including descriptions outside the diff that still claim the old behavior. Check decision relationships and identify verification gaps separately from confirmed defects.
6. Report findings by severity with concrete file references, impact, and evidence. State the inspected scope and limits even when no findings are found; saying a review ran does not establish correctness. Separate implementation findings, documentation conflicts, and unverified behavior.

## Evidence and Completion

Keep a compact record in the task result or an existing project work record: project/change identifier, skill/version from `skill.yaml` (or unknown), inspected paths, findings/artifacts, checks and results, and remaining gaps. Separate observed facts from causal hypotheses and proposed repairs. Label agent-applied work as self-reported; cite runtime-observed invocation only when a runtime record exists. Installation or reading a skill does not prove prior execution; never infer usage rates or backfill history. Separate implementation, documentation, and verification status, including untested device/service behavior. Use relative paths where practical; omit secrets, personal data, and conversation dumps. No separate log file is required for a small task.

## Anti Patterns

- Prioritizing style comments over behavioral or architectural risk.
- Approving changes without verification evidence.
- Treating missing tests as acceptable when behavior changed.
