# TStack Context

## Product

TStack is a cross-platform SaaS starter for launching products quickly with agents. Keep its organization understandable and its conventions explicit enough to spot unwanted complexity in review.

## Workspace boundaries

- `apps/*` contains applications; `packages/*` contains shared packages. Root pnpm and Turbo scripts orchestrate the workspace.
- The Effect API owns its HTTP contract. Orval generates the SDK from that contract; consuming apps use the SDK without owning API business rules.
- `packages/harness` holds reusable guidance, doctrine and skills. The template is independent from app frameworks; project-specific details stay in app/package docs and the real root working documents.

## Terms

- Harness: agent-facing instructions, task skills and shared engineering doctrine.
- Doctrine: coding principles used across tasks, loaded for the relevant subject.
- Skill: a task method, classified as Plan, Build, Release, Operate or Misc. Categories do not require a sequential workflow.

## Current limits

Cloud activation remains deferred. Follow app-specific prerequisites and obtain authorization before external resource operations. Native Android validation of the Expo scaffold remains open; JavaScript exports do not establish native correctness.
