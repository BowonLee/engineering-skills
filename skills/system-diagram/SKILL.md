# System Diagram

## Objective

Create or update lightweight architecture diagrams that explain system context, containers, components, data flow, dependencies, or deployment relationships using project evidence.

## Project Scope

Confirm the target project root and its own `engineering.yaml`, then read its generated context index if present and open the relevant source documents. The index is a locator, not the specification. If configuration or the index is absent/stale, report that limit and use local evidence; do not inherit a sibling project's configuration or install dependencies implicitly. When work moves to another root, identify its skill setup and document owners anew. Apply only relevant skills; briefly explain skipped ADR/diagram work when it might otherwise be expected.

## Workflow

1. Use the project scope and source documents established above.
2. Identify the diagram purpose: explain current state, proposed design, migration, integration, dependency direction, or deployment.
3. Inspect relevant architecture docs, ADRs, specs, and code paths before drawing relationships.
4. Assess whether changed boundaries, data/control flow, storage/communication ownership, deployment, or external integrations need a diagram to be clear. For small parameter, copy, or local implementation changes, record why no diagram is needed and stop here unless the user explicitly requested one.
5. Choose the smallest useful diagram level: context, container, component, sequence, data flow, dependency, or deployment.
6. Prefer Mermaid markdown when the project has no stronger diagram convention.
7. Label boundaries, ownership, external systems, protocols, storage, and direction of dependency or data flow.
8. Distinguish current state from proposed state. Do not mix them in one unlabeled diagram.
9. Store or update the diagram in the relevant project documentation path and link it from related architecture docs or ADRs.
10. Verify syntax when a renderer or markdown preview command is available, and verify that links from the surrounding documentation resolve.

## Mermaid Patterns

```mermaid
flowchart LR
  User[User] --> App[Application]
  App --> Domain[Domain]
  App --> Adapter[External Adapter]
  Adapter --> External[External System]
```

```mermaid
sequenceDiagram
  participant Client
  participant API
  participant Service
  Client->>API: Request
  API->>Service: Command
  Service-->>API: Result
  API-->>Client: Response
```

## Evidence and Completion

Keep a compact record in the task result or an existing project work record: project/change identifier, skill/version from `skill.yaml` (or unknown), inspected paths, findings/artifacts, checks and results, and remaining gaps. Separate observed facts from causal hypotheses and proposed repairs. Label agent-applied work as self-reported; cite runtime-observed invocation only when a runtime record exists. Installation or reading a skill does not prove prior execution; never infer usage rates or backfill history. Separate implementation, documentation, and verification status, including untested device/service behavior. Use relative paths where practical; omit secrets, personal data, and conversation dumps. No separate log file is required for a small task.

## Anti Patterns

- Drawing diagrams from assumptions instead of repository evidence.
- Creating large diagrams that mix every system detail into one unreadable view.
- Omitting direction, ownership, or boundary labels.
- Mixing proposed and current architecture without explicit labels.
- Creating a diagram for a small change without explaining what relationship it clarifies.
- Updating a diagram file while leaving stale or broken references in the main documentation.
- Treating diagrams as a substitute for ADRs or architecture notes.
