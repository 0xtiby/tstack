---
name: implement-with-tdd
description: Implements specified behavior through red-green-refactor cycles. Use when adding behavior test-first or turning a reproduced bug into regression coverage.
metadata:
  phase: build
---

# Implement With TDD

Read [testing](../../../docs/engineering/testing.md), [code design](../../../docs/engineering/code-design.md) and the project's check commands in `docs/coding-standards.md`. Load data or security doctrine only when the behavior touches those risks.

1. Identify the next observable behavior and the public interface through which a caller uses it. Resolve blocking product choices, then work within the agreed scope.
2. **Red:** write one test with an independently derived expected result. Run it and confirm it fails because the behavior is missing, not because setup is broken.
3. **Green:** implement the smallest correct behavior that passes. Run the test again; do not add speculative behavior or hard-code the fixture's answer.
4. **Refactor:** with tests green, simplify names and structure without changing behavior. Rerun the affected checks.
5. Repeat for the next behavior, then run broader checks appropriate to the changed boundary.

Start with a thin integrated path rather than writing all tests or all layers ahead of time. For a bug, the first failing test must reproduce the reported failure. If the real path cannot be exercised, state the missing access or test seam instead of substituting a test of unrelated internals.

Report the delivered behavior, any check that could not run and remaining risk. Commit, push and release actions remain separate from the TDD loop.
