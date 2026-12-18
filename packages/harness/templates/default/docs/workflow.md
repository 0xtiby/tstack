# Choose a workflow

Start with what you already know. Skip any step whose result you already have. Each path shows skills you can use independently, not an automatic sequence.

| Situation                                        | Path                                                                                         |
| ------------------------------------------------ | -------------------------------------------------------------------------------------------- |
| A. Reproducible bug with a known expected result | `create-issue` → `implement-with-tdd` → `code-review`                                        |
| B. Small feature with an unresolved rule         | `clarify-with-context` → `create-issue` → `implement-with-tdd` → `code-review`               |
| C. Technical migration that preserves behavior   | `clarify-with-context` → `break-into-issues` → implement and review each slice               |
| D. Feature with shared product decisions         | `clarify-with-context` → `write-prd` → `break-into-issues` → implement and review each slice |
| E. Feature already specified in a document       | Existing document → `break-into-issues` → implement and review each slice                    |

## Decide whether to write a PRD

If the conversation disappeared, what product decisions would the issues lose? Use a product requirements document (PRD) to preserve shared rules, tradeoffs or acceptance criteria for the whole experience. Reuse an existing spec when it covers those decisions. If one issue says everything, skip the PRD.

Decide how to split the work separately. A refund policy may need a PRD and just one issue. A migration may need several issues and no PRD.

In Linear, keep the PRD in a project document, or a team document if it spans projects. Keep executable work on the board. Link the relevant section in an issue’s `Context` when it explains a decision. Someone should still be able to verify the issue without reconstructing its requirements from the PRD.

## Give a parent issue its own result

The [PRD template](../.agents/skills/write-prd/prd-template.md) captures the product rules. Each issue, including a parent, uses the same [issue template](../.agents/skills/create-issue/issue-template.md). Hide the children: can you still name and verify the result the parent owns?

```text
Document: PRD — Authentication

Parent: Allow sign-in with an external provider
├── Allow sign-in with Google
├── Allow sign-in with GitHub
└── Allow sign-in with Apple
```

For example, the parent can require that a user who cancels Google sign-in can immediately choose Apple and reach the original destination. Each child verifies one provider. The parent verifies switching between them.

If each provider can ship independently and there is no shared result to check, put the three issues directly in the project. Use blocking relationships to express order. A parent alone says nothing about which child can start first.
