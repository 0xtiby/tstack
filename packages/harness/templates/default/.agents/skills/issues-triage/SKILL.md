---
name: issues-triage
description: Qualifies incoming bugs and feature requests and recommends the next action. Use for issue readiness and backlog triage, not deep debugging or implementation.
metadata:
  phase: operate
---

# Issues Triage

Turn an incoming issue into a clear next action without solving the whole task.

1. Read the full issue and discussion, then check relevant project context and code. Treat reported behavior and proposed causes as claims to verify.
2. Classify the request as a bug, enhancement or unclear need. For bugs, attempt the supplied reproduction when practical; use `debug` if a deeper investigation is needed.
3. Recommend one outcome: needs information, ready to implement, needs a human decision, or out of scope. Explain the evidence and ask only the questions blocking that outcome.
4. For ready work, state the desired behavior, bounded scope, verifiable acceptance criteria and risks. Use [testing](../../../docs/engineering/testing.md) to check whether the criteria are observable.

Keep the recommendation concise. When GitHub updates are requested, show the intended comment, label changes or closure and apply only the authorized actions in the confirmed repository. Use existing repository labels; do not introduce a new label taxonomy automatically.
