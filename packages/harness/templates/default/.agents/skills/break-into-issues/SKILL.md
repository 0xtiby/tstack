---
name: break-into-issues
description: Splits a specification, product plan or architecture improvement into small verifiable issues. Use when asked to break down work; architecture work needs no product PRD.
---

# Break Into Issues

Start from the supplied plan or parent issue, resolved conversation, relevant code and project constraints. Resolve blocking decisions before marking a task ready for implementation.

## Choose slices

- Apply the [parent issue test](../../../docs/workflow.md#give-a-parent-issue-its-own-result) before grouping issues. When a specification explains a decision, link the relevant section in `Context` and keep the outcome and criteria in the issue.
- For product behavior, use thin end-to-end slices that deliver a useful result. Avoid separate database, API, UI and test tickets for the same behavior.
- For architecture work, use small behavior-preserving steps with an explicit verification path. Read [code design](../../../docs/engineering/code-design.md) and [testing](../../../docs/engineering/testing.md) for the affected boundaries.
- Give each task one outcome, acceptance criteria, dependencies and out-of-scope limits. Identify decisions that still require a person; do not treat a blocked task as ready.

## When a contract cannot change in one passing slice

Use expand and contract only when a coordinated change would break existing consumers. For stored records, check [data modeling](../../../docs/engineering/data-modeling.md).

1. Expand: support both forms and verify existing consumers still work.
2. Migrate: group consumers or records into independently verifiable batches blocked by expansion. Keep checks passing after each batch.
3. Contract: block removal on every batch and evidence that no deployed consumer or retained record still requires the old form. Verify the final contract without the compatibility path.

## Publish the agreed breakdown

Show the proposed tasks and dependency order before publishing, unless that exact breakdown was already approved. Use the [shared issue template](../create-issue/issue-template.md) for each task. Include the verification scenario in the acceptance criteria and omit unused sections.

When authorized, publish to the confirmed tracker, blockers first so dependent tasks can reference real issues. Use native relationships where available. Return the links and which tasks can start now. Do not change parent issues or labels unless requested.
