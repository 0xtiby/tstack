---
name: understand-codebase
description: Explains how an existing area works by tracing its code, callers and tests. Use for codebase orientation before implementation, without turning exploration into a refactor.
metadata:
  phase: build
---

# Understand Codebase

Build the smallest useful map that answers the user's question.

1. Start from the named behavior, entrypoint or module. Read relevant `docs/context.md` terms and ADRs.
2. Trace the real callers, collaborating code, external boundaries and tests. Use [code design](../../../docs/engineering/code-design.md) to explain responsibilities without proposing a new architecture.
3. Explain the observed behavior with links to the few files that matter. Describe ownership, important data transformations and the tests that protect the path.
4. State unknowns and distinguish inference from evidence.

Keep the explanation proportional to the question. Do not edit code, generate a permanent map, diagnose a bug or create improvement issues unless requested.
