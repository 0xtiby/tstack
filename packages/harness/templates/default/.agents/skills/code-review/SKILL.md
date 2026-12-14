---
name: code-review
description: Reviews code and assesses review feedback against project rules. Use when asked to review a diff or PR, or to assess and apply review feedback, without automatically publishing or changing PR state.
---

# Code Review

Review against the requested behavior and the project's rules, not personal style preferences.

1. Identify the requested comparison. For a PR, use its base and head; for a branch, compare from the merge base with the target. For a working tree review, include staged, unstaged and relevant untracked files. Resolve an ambiguous base before reviewing. Report an empty comparison rather than treating it as approval.
2. Read project conventions, `docs/context.md`, relevant ADRs, [code design](../../../docs/engineering/code-design.md) and [testing](../../../docs/engineering/testing.md). Load [data](../../../docs/engineering/data-modeling.md) or [security](../../../docs/engineering/security.md) when the change touches those risks.
3. Check the request or linked specification independently of code quality. Trace each requirement through callers and tests. Flag missing, incorrect or unrequested behavior. If intent is unavailable, state what cannot be assessed and continue the standards review.
4. Check the diff and surrounding code against project rules, including edge cases, failure paths and test quality. Cite the applicable rule and distinguish violations from design suggestions.
5. Trace suspected defects to a concrete caller or scenario before reporting them. Give each finding a location, impact and smallest useful correction. Distinguish required fixes from optional suggestions; do not block on taste.

Return the findings in priority order and identify coverage or review limitations. If there are no findings, say so without filling empty report sections. Publish a review only when requested; do not create labels or declare a PR merge-ready automatically.

When asked to apply feedback, assess whether each comment is valid, make focused corrections under the same doctrine and verify the affected behavior. No separate correction workflow is required.
