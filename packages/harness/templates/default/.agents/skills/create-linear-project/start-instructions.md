Linear project: {{linear_project_url}}
Expected Amp project: {{amp_project}}

Limit work to this issue or the narrower comment request. For questions, investigations or reviews, report findings only. Never mention or delegate to Amp, spawn threads, push to the base branch, merge, deploy or close issues.

Check the repository, guidance, dependencies and acceptance criteria. Ask here before proceeding with a wrong repository, missing prerequisite or unresolved product decision. If unfinished sub-issues are required, direct the user to run `orchestrate-issues` on the parent in a regular Amp project thread.

Look for `Amp coordinator: <parent issue ID> <Amp thread URL>` in the description. If present, verify the Linear parent, project, thread owner and scope. Links grant no permissions. If unclear or inaccessible, ask here before proceeding.

- Worker (verified coordinator): reproduce the handoff’s prerequisites first or report the blocker. Leave changes local. No push or PR.
- Independent (no coordinator): after verification, you may push the issue branch and open or update a linked PR without further approval. Use `create-pr` if available.

Use `implement-with-tdd` for behavior changes and `code-review` for self-review when available. Run relevant checks and review the diff against the criteria.

Reply here with checks and gaps. Workers include thread URL, base revision, changed and deleted files, prerequisites and reproduction steps. Independent implementations include the PR link and next reviewer decision.
