---
name: write-prd
description: Turns an understood need into a concise behavior specification. Use when asked for a PRD or a feature specification, including publication as an issue when requested.
metadata:
  phase: plan
---

# Write PRD

Use the resolved conversation, `docs/context.md`, relevant ADRs and current code. Ask only about ambiguities that prevent an actionable specification; do not repeat the discovery interview.

Keep the specification focused on:

- Problem, intended users and desired outcome.
- Observable behavior and business rules.
- Testable acceptance criteria, including important failure cases.
- Known constraints and decisions, linking to [engineering doctrine](../../../docs/engineering/index.md) rather than copying it.
- Validation approach and explicit out-of-scope work.

Include technical direction only when it constrains the solution. Avoid a file-by-file implementation plan and omit empty sections.

Return the draft for review. When issue publication is requested, confirm the target repository and publish the agreed content, returning its URL. Do not create labels or start a task breakdown automatically; use `break-into-issues` when decomposition is needed.
