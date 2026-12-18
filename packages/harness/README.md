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

Integration Skills ship alongside the other skills in `.agents/skills/`. Only the integrations you use need access to external tools. None of the workflows above depend on them.

[create-linear-project](templates/default/.agents/skills/create-linear-project/SKILL.md) requires an explicit route to an existing Amp project. You need Amp workspace admin access and a workspace installation of Linear.

- For a new project, ask the agent to create it and route it to the target Amp project.
- For an existing project, give the agent its Linear URL and the target Amp project. It can update routing without editing Linear.

During setup, the agent fills the [Start Instructions template](templates/default/.agents/skills/create-linear-project/start-instructions.md) with both project references and asks before saving the text on the Amp route. Amp sends that text to new sessions. It allows implementation sessions to push a branch and open a PR, but leaves merging to you. Editing the template later does not change saved routes.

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
