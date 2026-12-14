---
name: inspect-architecture
description: Inspects an area for recurring architectural friction and proposes focused improvement issues. Use for ongoing maintainability checks after feature work, without performing the refactor.
---

# Inspect Architecture

Inspect the area under current maintenance pressure, not the whole repository by default. Read relevant context, ADRs, [code design](../../../docs/engineering/code-design.md) and [testing](../../../docs/engineering/testing.md).

1. Trace the affected responsibilities and callers. Look for repeated business knowledge, changes scattered across unrelated modules, interfaces that expose sequencing or provider details, and behavior that is hard to test.
2. Ground each concern in concrete code, a recent change or test setup. History can reveal repeated friction; churn alone is not proof of a design problem.
3. Ask whether removing an abstraction would remove complexity or spread it across callers. Recommend changes only where they reduce a demonstrated cost; leaving working code alone is a valid result.
4. When a hard-to-reverse interface has multiple plausible designs, sketch two distinct contracts for the same caller, success case and failure. Compare what callers must know, where a rule change lands and how each design can be tested. Recommend one and explain the tradeoff.
5. For each worthwhile improvement, propose one focused issue with the problem, evidence, desired outcome, behavior to preserve and a verification path. Include unresolved decisions and out-of-scope limits.

When the user authorizes publication, create the selected issues directly in the confirmed repository. Do not require a parent architecture-opportunity issue or a separate decomposition stage. Use `break-into-issues` only if an improvement is too large for one verifiable task.

Return the highest-priority findings and issue links when created. Do not refactor code, create labels or publish every observation automatically.
