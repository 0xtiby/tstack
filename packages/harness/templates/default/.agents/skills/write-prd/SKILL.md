---
name: write-prd
description: Drafts a product requirements document from an understood need. Use for a PRD or feature specification. Use create-issue for a single work item.
---

# Write PRD

Use the resolved conversation, `docs/context.md`, relevant ADRs and current code. Ask only about ambiguities that prevent an actionable specification; do not repeat the discovery interview.

Fill in the [PRD template](prd-template.md) in the user's language. Omit `Decisions and Constraints` and `Out of Scope` when empty.

## Writing guidelines

- Express business rules as observable behavior. Explain why the team chose one outcome over another when that choice affects users.
- Describe how to verify the full journey, including important failures that individual issues could miss.
- Include technical decisions only when they constrain the solution. Link to relevant ADRs and [engineering doctrine](../../../docs/engineering/index.md) instead of copying them.
- Leave implementation plans, task breakdowns and file-level instructions out of the PRD.

## Delivery

Return the draft for review. Publish only when requested, as a document in the agreed location. Return its link, or the Markdown and the blocker if publication is unavailable. Leave task breakdown to `break-into-issues` when requested.
