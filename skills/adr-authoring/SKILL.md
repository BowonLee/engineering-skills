# ADR Authoring

## Objective

Create or update Architecture Decision Records so architecture-changing work has a durable decision, rationale, consequences, implementation impact, and verification criteria.

## Project Scope

Confirm the target project root and its own `engineering.yaml`, then read its generated context index if present and open the relevant source documents. The index is a locator, not the specification. If configuration or the index is absent/stale, report that limit and use local evidence; do not inherit a sibling project's configuration or install dependencies implicitly. When work moves to another root, identify its skill setup and document owners anew. Apply only relevant skills; briefly explain skipped ADR/diagram work when it might otherwise be expected.

## Workflow

1. Use the project scope and source documents established above.
2. Find existing ADR conventions, numbering, status values, and architecture docs.
3. Identify the decision being made. Do not write an ADR for routine implementation details.
4. Capture context, constraints, decision drivers, alternatives considered, and the selected decision.
5. State consequences clearly: benefits, costs, risks, migration impact, compatibility impact, and future constraints.
6. Link affected code boundaries, specs, tests, docs, and rollout work.
7. Mark unresolved questions separately from accepted assumptions.
8. Preserve the original decision and rationale. Link full supersession, partial amendment, or supplementation in both records, naming the affected clauses and what remains valid. Update current specs and architecture links separately; a new ADR alone does not resolve conflicting current claims.

## Decision Relationships

For an accepted AnimationLayer → Timer/bitmap migration, the new ADR supersedes the rendering clause of the old record. Mark that clause as historical and link the new ADR from it; leave unrelated decisions valid. For recovery storage or FIT additions, state whether the new record amends storage restrictions or supplements recording behavior, and identify who still owns activity recording. A proposed ADR does not supersede an accepted decision until accepted.

## ADR Template

The headings below are optional. Required information is the decision and its status, context/constraints, alternatives and rationale, consequences, implementation impact, verification, and applicable decision relationships. Prose that contains this information is sufficient; empty headings are not evidence.

```markdown
# ADR NNN: Title

## Status

Proposed | Accepted | Superseded | Deprecated

## Context

## Decision Drivers

## Options Considered

## Decision

## Consequences

## Implementation Impact

## Verification

## Related Documents

## Open Questions
```

## Evidence and Completion

Keep a compact record in the task result or an existing project work record: project/change identifier, skill/version from `skill.yaml` (or unknown), inspected paths, findings/artifacts, checks and results, and remaining gaps. Separate observed facts from causal hypotheses and proposed repairs. Label agent-applied work as self-reported; cite runtime-observed invocation only when a runtime record exists. Installation or reading a skill does not prove prior execution; never infer usage rates or backfill history. Separate implementation, documentation, and verification status, including untested device/service behavior. Use relative paths where practical; omit secrets, personal data, and conversation dumps. No separate log file is required for a small task.

## Anti Patterns

- Writing an ADR after implementation to justify accidental drift.
- Recording only the chosen option without alternatives and tradeoffs.
- Mixing multiple independent decisions into one ADR.
- Leaving verification and implementation impact out of architecture decisions.
- Treating ADRs as immutable when a superseding decision is needed.
