# Testing

Tests protect behavior callers rely on, so internal refactors should not require rewriting the assertions.

## Behavior and coverage

- Exercise public interfaces with real collaboration inside the project. Assert results, state changes or external effects, not private helpers or incidental call order.
- Cover the important success path, boundaries and failures of the changed behavior. Choose inputs that distinguish the intended behavior from a plausible wrong implementation.
- Add a regression test for a bug when a stable interface can reproduce it; confirm it fails without the fix.
- Keep fixtures small and expected results independent from the implementation. Control clocks, randomness and shared state so failures are reproducible.
- Keep existing behavior checks green during refactoring. Protect risky untested behavior with characterization tests before changing or moving it.

## TDD

- Use test-first development for new behavior and reproducible bug fixes. Take one observable behavior through a failing test, a passing implementation and behavior-preserving cleanup before starting another.
- Prefer a thin path through the real collaborating code over separate tests for each implementation layer.
- Use the `implement-with-tdd` skill for the detailed loop. Configuration, generated output and documentation need the appropriate validation, not artificial unit tests.

## Test doubles

- Replace external or nondeterministic boundaries, such as providers, clocks and file systems, when isolation is needed. Do not mock project-owned modules merely to simplify setup.
- Prefer a small fake or in-memory implementation when it represents the boundary more clearly than a mock.
- Verify an interaction only when that interaction is itself the observable contract. Keep simulated responses and failures realistic.
- Include integration checks at external boundaries where doubles cannot establish compatibility. A mocked test alone does not prove the real integration works.
