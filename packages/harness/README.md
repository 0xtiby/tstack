# Harness

Reusable agent guidance: instructions, engineering doctrine and independent skills. The payload lives in `templates/default`; it contains no application code, installer or release automation.

## Shared guidance

- [AGENTS.md](templates/default/AGENTS.md): entrypoint and working rules.
- [Project context](templates/default/docs/context.md): product meaning and vocabulary, filled in by each project.
- [Coding standards](templates/default/docs/coding-standards.md): project conventions and validation commands.
- [Engineering doctrine](templates/default/docs/engineering/index.md): code design, testing, data and security. Skills link to these rules instead of repeating them.
- [ADR template](templates/default/docs/adr/0000-template.md): significant decisions and their rationale.

## Skills by phase

This table is a navigation aid, not a delivery pipeline. Use only the skills the task needs; debugging also applies during Build. Skills remain directly under `.agents/skills/` for discovery. Detailed lifecycle guidance belongs in the product documentation; the template carries no phase metadata or separate catalog.

| Phase   | Skill                                                                                  | Purpose                                                    |
| ------- | -------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| Plan    | [clarify-with-context](templates/default/.agents/skills/clarify-with-context/SKILL.md) | Clarify a need against project context and code.           |
| Plan    | [technical-research](templates/default/.agents/skills/technical-research/SKILL.md)     | Check technical claims against primary sources.            |
| Plan    | [write-prd](templates/default/.agents/skills/write-prd/SKILL.md)                       | Specify behavior and acceptance criteria.                  |
| Plan    | [create-issue](templates/default/.agents/skills/create-issue/SKILL.md)                 | Draft or publish one issue in the chosen tracker.          |
| Plan    | [break-into-issues](templates/default/.agents/skills/break-into-issues/SKILL.md)       | Split product or architecture work into verifiable tasks.  |
| Build   | [understand-codebase](templates/default/.agents/skills/understand-codebase/SKILL.md)   | Explain the existing code before changing it.              |
| Build   | [implement-with-tdd](templates/default/.agents/skills/implement-with-tdd/SKILL.md)     | Implement one tested behavior at a time.                   |
| Build   | [refactor-safely](templates/default/.agents/skills/refactor-safely/SKILL.md)           | Improve structure while preserving behavior.               |
| Build   | [code-review](templates/default/.agents/skills/code-review/SKILL.md)                   | Review correctness, maintainability and risk.              |
| Build   | [create-pr](templates/default/.agents/skills/create-pr/SKILL.md)                       | Prepare or publish a PR with evidence and merge risks.     |
| Release | None yet                                                                               | No deployment or versioning workflow in this version.      |
| Operate | [debug](templates/default/.agents/skills/debug/SKILL.md)                               | Reproduce a failure and fix its confirmed cause.           |
| Operate | [inspect-architecture](templates/default/.agents/skills/inspect-architecture/SKILL.md) | Inspect recurring friction and propose improvement issues. |
| Operate | [issues-triage](templates/default/.agents/skills/issues-triage/SKILL.md)               | Qualify incoming work and identify the next action.        |
| Misc    | [ideate](templates/default/.agents/skills/ideate/SKILL.md)                             | Explore an idea before committing to delivery.             |
| Misc    | [handoff](templates/default/.agents/skills/handoff/SKILL.md)                           | Prepare another session to resume unfinished work.         |
| Misc    | [retro](templates/default/.agents/skills/retro/SKILL.md)                               | Identify harness improvements from session evidence.       |

## Optional Integration Skills

[new-project](templates/default/.agents/skills/new-project/SKILL.md) creates a GitHub repository and an Amp workspace project, then runs `create-linear-project`. For **No Project** threads, install both skill directories (including the template) in Amp’s personal or workspace skills repository.

[create-linear-project](templates/default/.agents/skills/create-linear-project/SKILL.md) routes a new or existing Linear project to an Amp project and asks before applying the [Start Instructions template](templates/default/.agents/skills/create-linear-project/start-instructions.md).

[orchestrate-issues](templates/default/.agents/skills/orchestrate-issues/SKILL.md) coordinates one parent and its direct sub-issues. Use the current Start Instructions on the route first. In a regular Amp thread in the target project, ask: “Orchestrate ENG-100, delegate its ready sub-issues to Amp, nest their threads here and open one PR.” The current thread integrates the results. For an independent ticket, delegate directly in Linear.

## Skills not included

| Skill                            | Replacement                                                                                        |
| -------------------------------- | -------------------------------------------------------------------------------------------------- |
| `break-architecture-into-issues` | `inspect-architecture` proposes focused issues directly; `break-into-issues` handles larger plans. |
| `fix-code-review`                | `code-review` assesses the feedback; apply valid comments as normal implementation work.           |

## Use in a project

Copy the payload, including `.agents`, into the target repository. Merge `AGENTS.md` with existing guidance and fill in context and coding standards; template prompts are not product facts. Standalone projects must receive real files, not links back to this monorepo.

TStack itself links root `.agents` and `docs/engineering` to this payload. Root `AGENTS.md`, context and coding standards are real project-owned files. Skills keep their own task methods; add a skill reference file only when the detail no longer fits a short `SKILL.md`.

## Maintain the harness

- Run `pnpm format:check` from the repository root. Review skill names, descriptions and relative links.
- When changing the payload or packaging, run `pnpm --filter @tstack/harness pack` and inspect the archive. The extracted template must include `.agents` and work without monorepo symlinks.
- Evaluate agent behavior separately; structural checks do not establish that an agent follows the instructions.
