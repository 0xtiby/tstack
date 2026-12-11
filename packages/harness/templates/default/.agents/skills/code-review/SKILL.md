---
name: code-review
description: Reviews code and assesses review feedback against project rules. Use when asked to review a diff or PR, or to assess and apply review feedback, without automatically publishing or changing PR state.
---

# Code Review

Review against the requested behavior and the project's rules, not personal style preferences.

1. Read the request or linked issue, the diff and relevant surrounding code. Establish the intended outcome and review scope before judging the implementation.
2. Read project conventions, `docs/context.md`, relevant ADRs, [code design](../../../docs/engineering/code-design.md) and [testing](../../../docs/engineering/testing.md). Load [data](../../../docs/engineering/data-modeling.md) or [security](../../../docs/engineering/security.md) when the change touches those risks.
3. Check observable behavior, edge cases, failure paths, test quality and accidental scope expansion. Trace suspected defects to a concrete caller or scenario before presenting them as findings.
4. Give each finding a location, impact and smallest useful correction. Distinguish required fixes from optional suggestions; do not block on taste.

Return the findings in priority order and identify coverage or review limitations. If there are no findings, say so without filling empty report sections. Publish a review only when requested; do not create labels or declare a PR merge-ready automatically.

When asked to apply feedback, assess whether each comment is valid, make focused corrections under the same doctrine and verify the affected behavior. No separate correction workflow is required.
