---
name: debug
description: Reproduces a failure, tests hypotheses and fixes its confirmed cause. Use for bugs, failing checks or performance regressions during development or operation.
---

# Debug

Establish a repeatable signal for the reported failure before changing behavior. Read the relevant code, project context and recent changes; use [testing](../../../docs/engineering/testing.md) for regression coverage.

1. Reproduce the user's scenario with a test, request, CLI invocation or browser interaction. Confirm the symptom matches the report. For performance, measure a baseline; for intermittent failures, capture the conditions and reproduction rate.
2. Reduce the case until it is fast and predictable enough to distinguish causes. For a regression, compare with the last known good state, for example with `git bisect`. If reproduction is blocked, state what access or evidence is missing rather than claiming a diagnosis.
3. Form falsifiable hypotheses and test their predictions with targeted inspection or temporary instrumentation. Change one variable at a time; confirm that the suspected code or data occurs in the failing path.
4. Turn the reproduction into a failing regression test when a stable interface supports it. Fix the confirmed cause under [code design](../../../docs/engineering/code-design.md), then rerun the original scenario and affected adjacent checks.
5. Remove temporary instrumentation and experiments. Report the confirmed cause and remaining uncertainty. Include the command or manual steps actually run, the exact symptom checked and the before/after result. For intermittent failures, compare failures over equal trial counts under the same conditions; zero observed failures does not prove elimination.

Remove secrets and personal data from commands, output and captures before sharing. If the reproduction needs private inputs, describe the required conditions without copying those inputs.

Keep the fix focused. Note architectural friction for later inspection rather than expanding the bug fix into a redesign. This skill does not authorize production writes, deployments or incident-response actions.
