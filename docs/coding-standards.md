# TStack Coding Standards

## Conventions

- Use the toolchain and workspace commands in the [root README](../README.md#setup). Keep app and package ownership boundaries intact.
- Follow the four [engineering doctrines](engineering/index.md), loading only the documents the task needs. Documentation and filename rules live in [AGENTS.md](../AGENTS.md).
- Follow each app's existing structure instead of adding generic layers. The [API](../apps/api/README.md#code-organization), [web](../apps/web/README.md#server-boundaries) and [mobile](../apps/mobile/README.md) docs own framework-specific conventions.
- API contract changes regenerate OpenAPI and both SDK entrypoints together. Follow the [SDK procedure](../packages/sdk/README.md#change-the-api-and-sdk-together); never edit generated files manually.
- Add a dependency or architecture layer only when the requested behavior requires it; ask before additions outside that scope.

## Validation

Run commands from the repository root. Use the affected workspace's scripts for a narrow check, then broaden validation for shared changes. The [quality policy](../README.md#quality-policy) defines root lint, formatting, type, test and build checks. Use its commands directly.

Harness-only edits need formatting and checks of skill metadata, links and standalone template contents. Agent behavior must be evaluated separately; structural checks do not establish that an agent follows the instructions.

Local checks do not authorize cloud operations. Deployment and native build prerequisites stay in the relevant app docs.
