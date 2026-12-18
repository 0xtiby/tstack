---
name: clarify-with-context
description: Clarifies a feature or plan against project vocabulary, decisions and code. Use when a concrete need still has unresolved behavior or scope before specification.
---

# Clarify With Context

Reach a shared understanding of the requested behavior without restarting discovery already resolved in the conversation.

1. Read `docs/context.md`, relevant ADRs and enough code to check the current behavior.
2. Identify unresolved scope, business terms and acceptance conditions. Distinguish observed behavior from assumptions; surface contradictions between the request, docs and code.
3. Investigate facts available in the repository. For competing meanings, find a case where they imply different behavior. For example, can a partially shipped order be cancelled in full, or only its unshipped items? Ask one question at a time, with a recommended answer. Name the distinction in the relevant domain if both meanings are valid.
4. Apply [code design](../../../docs/engineering/code-design.md) when the discussion changes domain concepts or boundaries. Record confirmed durable terminology in `docs/context.md` when documentation changes are in scope; otherwise propose the edit. Keep temporary plans out of context.
5. Propose an ADR only for a lasting constraint, a surprising choice or a tradeoff future work must understand. Record it from `docs/adr/0000-template.md`, using the next sequential number and a kebab-case file name.

Finish with a short statement of the agreed behavior, scope and remaining questions. Use the [workflow guide](../../../docs/workflow.md) to decide whether any product decisions need a PRD before implementation.
