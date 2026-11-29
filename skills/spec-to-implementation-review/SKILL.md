# Spec To Implementation Review

## Objective

Verify that implementation behavior, tests, and documentation match the feature specification or requested change.

## Project Scope

Confirm the target project root and its own `engineering.yaml`, then read its generated context index if present and open the relevant source documents. The index is a locator, not the specification. If configuration or the index is absent/stale, report that limit and use local evidence; do not inherit a sibling project's configuration or install dependencies implicitly. When work moves to another root, identify its skill setup and document owners anew. Apply only relevant skills; briefly explain skipped ADR/diagram work when it might otherwise be expected.

## Workflow

1. Use the project scope and source documents established above.
2. Locate the relevant spec, issue, PR description, user request, or acceptance criteria.
3. Extract the required behaviors, non-goals, edge cases, and verification expectations.
4. Compare the implementation against each requirement.
5. Check whether tests prove the required behaviors and likely regressions.
6. Identify missing docs, ADRs, migrations, or release notes when the spec implies them.
7. Return a compact requirement-to-evidence table for important requirements: requirement | implementation location | verification evidence/result | current document/decision | status and repair or unverified gap. Map checks to behavior, not test counts. Separate build, simulator, physical-device, and external-service results when relevant; success at one level does not prove another.

## Evidence and Completion

Keep a compact record in the task result or an existing project work record: project/change identifier, skill/version from `skill.yaml` (or unknown), inspected paths, findings/artifacts, checks and results, and remaining gaps. Separate observed facts from causal hypotheses and proposed repairs. Label agent-applied work as self-reported; cite runtime-observed invocation only when a runtime record exists. Installation or reading a skill does not prove prior execution; never infer usage rates or backfill history. Separate implementation, documentation, and verification status, including untested device/service behavior. Use relative paths where practical; omit secrets, personal data, and conversation dumps. No separate log file is required for a small task.

## Anti Patterns

- Treating implementation completeness as proven because code exists.
- Treating tests as sufficient when they do not map to the stated acceptance criteria.
- Expanding scope beyond the spec without calling out the product or architecture decision.
- Ignoring non-goals and compatibility constraints.
