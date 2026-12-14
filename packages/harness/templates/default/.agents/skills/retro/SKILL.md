---
name: retro
description: Reviews a completed or stalled agent session when asked how to improve the harness, instructions or automated checks.
---

# Session Retrospective

Use the requested session's available evidence. If the trace is incomplete, identify the gap rather than inferring what the agent saw.

1. Locate a specific mistake, repeated lookup or blocked step. State its cost and the evidence for it. Separate one-off failures from recurring patterns.
2. Inspect existing checks and instructions. For a mechanical mistake, first find out whether an existing check was skipped, misconfigured or missing from CI.
3. Prefer the smallest prevention: connect a check, repair a misleading link or remove conflicting guidance. Reserve prose for decisions requiring judgment. Keep project facts out of shared doctrine.
4. Rank proposals by impact. For each, name the owning file or check, a replay that would expose the original problem and a nearby case that should remain unaffected.

Return recommendations for review. If no change is justified, say why. Do not edit the harness or run new agent sessions as part of the retrospective.
