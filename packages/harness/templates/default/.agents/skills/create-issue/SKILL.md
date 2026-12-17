---
name: create-issue
description: Drafts or publishes a single issue from a bug report, feature request or technical task. Use when asked to write or file one ticket. Use break-into-issues to split a plan.
---

# Create an Issue

Write a short action title and fill in the [issue template](issue-template.md) in the user's language. Keep one independently verifiable outcome. For a bug, include the steps to reproduce and the observed behavior. Ask about missing decisions that change the expected result rather than inventing requirements.

Keep Outcome and Acceptance Criteria. Omit empty sections and project-wide conventions. Use native tracker fields for supplied metadata and relationships when available; otherwise include relevant dependencies in Context.

For a draft, return the title and Markdown without publishing. When asked to publish, use the requested tracker or the project's default. Ask if the destination is ambiguous. If the tracker is unavailable, return the draft and explain what prevented publication. Otherwise verify the created issue and return its link.
