# Agent Instructions

## Project guidance

- Read [coding standards](docs/coding-standards.md) before changing code.
- Read [project context](docs/context.md) for product behavior and domain language; read relevant decisions in `docs/adr/` before changing their constraints.
- Use the [engineering index](docs/engineering/index.md) to load only the doctrine relevant to the task.
- Skills under `.agents/skills/` provide task methods. Use them independently; a small change does not require a PRD or an issue breakdown.

## Working rules

- Make the smallest change that delivers the requested outcome. Keep unrelated cleanup out of the diff.
- Follow existing project patterns. Ask before adding a runtime dependency and explain why existing tools do not cover the need. Ask before introducing an architecture layer outside the requested behavior.
- Verify affected behavior with the project's configured checks. Report the result and any unverified risk.
- Keep docs concise and task-focused. Explain non-obvious choices; link to rules and procedures instead of copying them.
- Publish issues, reviews, labels or code only when the user authorizes that action. A skill describes a method, not permission to change shared state.
