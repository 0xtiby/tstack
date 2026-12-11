---
name: break-into-issues
description: Splits a specification, product plan or architecture improvement into small verifiable issues. Use when asked to break down work; architecture work needs no product PRD.
metadata:
  phase: plan
---

# Break Into Issues

Start from the supplied plan or parent issue, resolved conversation, relevant code and project constraints. Resolve blocking decisions before marking a task ready for implementation.

## Choose slices

- For product behavior, use thin end-to-end slices that deliver a useful result. Avoid separate database, API, UI and test tickets for the same behavior.
- For architecture work, use small behavior-preserving steps with an explicit verification path. Read [code design](../../../docs/engineering/code-design.md) and [testing](../../../docs/engineering/testing.md) for the affected boundaries.
- Give each task one outcome, acceptance criteria, dependencies and out-of-scope limits. Identify decisions that still require a person; do not treat a blocked task as ready.

## Publish the agreed breakdown

Show the proposed tasks and dependency order before publishing, unless that exact breakdown was already approved. Use [the issue template](issue-template.md), omitting sections that do not apply.

When authorized, create issues in the confirmed repository, blockers first so dependent tasks can reference real issue numbers. Return the links and which tasks can start now. Do not change parent issues or labels unless requested.
