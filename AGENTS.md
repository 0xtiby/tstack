# TStack Agent Instructions

## Project guidance

- Read [coding standards](docs/coding-standards.md) before changing code and [project context](docs/context.md) for product behavior or domain language.
- Load only the relevant [engineering doctrine](docs/engineering/index.md). Check `docs/adr/` before changing an established architectural decision.
- Use the [harness skills](packages/harness/README.md#skills-by-phase) independently; a small change does not require a PRD or issue breakdown.
- Make the smallest change that delivers the requested outcome. Keep unrelated cleanup out of the diff and follow existing workspace patterns.
- Verify affected behavior with the configured checks. Report any unverified risk.
- Publish issues, reviews, labels or code only when authorized by the user.
- Root `.agents` and `docs/engineering` link to the generic harness in `packages/harness/templates/default`. Edit those sources; keep project context, coding standards and ADRs as real project-owned files. Standalone copies must not depend on monorepo symlinks.
- When maintaining the harness here, its template instructions and placeholder docs are distributable content. Use the real root context and coding standards for TStack repository work.

## Documentation

- Write concise, task-focused documentation in English.
- Use descriptive headings, short bullets for rules, and numbered steps for procedures. Keep one idea per item; avoid dense paragraphs.
- Show the exact command, file, or minimal example needed to act, and the expected result when it is not obvious.
- Explain non-obvious choices briefly. Omit implementation narratives, repeated context, and generic advice.
- Keep necessary prerequisites and safety warnings next to the affected action.
- Keep each rule or procedure in one source of truth; link to it instead of repeating it.

## File names

- Use kebab-case for file names, except conventional or tool-required names such as `README.md`, `AGENTS.md` and Astro's `[...slug].astro` routes.
