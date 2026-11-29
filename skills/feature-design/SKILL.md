# Feature Design

## Objective

Turn a feature request or spec into an implementation-ready design with clear boundaries, flows, state/data/API changes, documentation needs, and verification criteria.

## Project Scope

Confirm the target project root and its own `engineering.yaml`, then read its generated context index if present and open the relevant source documents. The index is a locator, not the specification. If configuration or the index is absent/stale, report that limit and use local evidence; do not inherit a sibling project's configuration or install dependencies implicitly. When work moves to another root, identify its skill setup and document owners anew. Apply only relevant skills; briefly explain skipped ADR/diagram work when it might otherwise be expected.

## Workflow

1. Use the project scope and source documents established above.
2. Locate the source request, feature spec, acceptance criteria, issue, PR description, or user story.
3. Extract goals, non-goals, user-visible behavior, edge cases, compatibility constraints, and success criteria.
4. For additions, removals, or scope reductions, re-check existing specs and non-goals so obsolete behavior is marked historical, removed, or still intentionally out of scope.
5. Identify affected feature/module/subdomain boundaries and existing patterns to reuse.
6. Design the user flow, data flow, API contracts, state transitions, error handling, and migration needs at the level required by the change.
7. Call out architecture decisions that require `architecture-design` or `adr-authoring`.
8. Define test coverage: unit, integration, end-to-end, visual, accessibility, migration, or operational checks as relevant.
9. List documentation updates for specs, architecture, ADRs, design system, and release notes.
10. Produce a concise handoff that an implementer can execute without rediscovering scope.

## Output Shape

```text
Feature goal
Source requirements
Non-goals
Affected boundaries
User flow
Data/API/state changes
Error and edge cases
Architecture decisions needed
Test plan
Documentation updates
Implementation handoff
Open questions
```

## Evidence and Completion

Keep a compact record in the task result or an existing project work record: project/change identifier, skill/version from `skill.yaml` (or unknown), inspected paths, findings/artifacts, checks and results, and remaining gaps. Separate observed facts from causal hypotheses and proposed repairs. Label agent-applied work as self-reported; cite runtime-observed invocation only when a runtime record exists. Installation or reading a skill does not prove prior execution; never infer usage rates or backfill history. Separate implementation, documentation, and verification status, including untested device/service behavior. Use relative paths where practical; omit secrets, personal data, and conversation dumps. No separate log file is required for a small task.

## Anti Patterns

- Treating a feature request as ready for implementation without extracting acceptance criteria.
- Adding or trimming requirements while leaving older specs or non-goals to read as current behavior.
- Designing UI, API, and data changes independently when they affect the same behavior.
- Expanding scope beyond the request without recording the product or architecture decision.
- Skipping documentation and tests in the design handoff.
- Hiding unknowns inside vague implementation tasks.
