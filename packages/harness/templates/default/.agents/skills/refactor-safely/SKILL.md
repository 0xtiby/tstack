---
name: refactor-safely
description: Improves code structure within an agreed scope while preserving observable behavior. Use for targeted refactoring, including risky or untested code.
metadata:
  phase: build
---

# Refactor Safely

Apply [code design](../../../docs/engineering/code-design.md) and [testing](../../../docs/engineering/testing.md). Read relevant ADRs before changing established boundaries.

1. Identify the friction to remove, affected callers and behavior that must stay unchanged. Narrow broad cleanup requests to a coherent change.
2. Read the existing code and tests. For risky untested behavior, add characterization tests through a stable interface and confirm they pass before moving code. Document surprising behavior being deliberately preserved.
3. If dependencies prevent characterization, identify the smallest boundary change that enables a test. Explain the risk before making that structural change; avoid broad rewrites to obtain a test seam.
4. Make one behavior-preserving transformation at a time. Keep the relevant checks green after each meaningful step.
5. Verify the affected callers and compare the result with the original goal. Remove obsolete code belonging to the refactor, leaving unrelated cleanup alone.

Explain which responsibility became simpler and how behavior preservation was checked. A requested behavior change is a separate implementation step, not a silent part of the refactor.
