---
name: new-project
description: Sets up a new GitHub repository, Amp workspace project and routed Linear project from a No Project thread. Use for end-to-end project setup or resuming it. For Linear setup on an existing Amp project, use create-linear-project.
---

# Start a new project

Work without a checkout. Never use the current directory as a repository source or change its remotes. For a preview, report the proposed setup without writing to any service.

## Check access before creating anything

1. Resolve the GitHub owner and repository name, Amp workspace, Linear workspace, team and project name. Ask for missing or ambiguous choices. Default to a private repository and use its name for both projects unless specified otherwise.
2. Confirm that `create-linear-project` and its `start-instructions.md` are available in this thread. Check GitHub access with `gh api user`, Linear team access through Linear, and the active Amp workspace, matching installation and routing permissions with `list_linear_agent_routing`. Stop if a prerequisite is missing.
3. Check GitHub, `amp projects list --include-archived` and Linear for existing resources. On a retry, reuse verified matches from the previous run. Ask before adopting unrelated resources, including a same-name project. Confirm the proposed mapping and visibility if the user hasn't authorized them.

## Create only missing resources

1. Create the GitHub repository with `gh repo create OWNER/REPO --private --add-readme`. Use public visibility only when explicitly requested. Verify the owner, URL, visibility and initial branch with `gh repo view OWNER/REPO --json nameWithOwner,url,visibility,defaultBranchRef`.
2. Create the Amp project with `amp projects create OWNER/REPO --workspace`. Verify the returned workspace and repository with `amp projects get WORKSPACE/PROJECT` and confirm the project is available to `list_linear_agent_routing`. Stop on a mismatch; never fall back to a personal project.
3. Load `create-linear-project` in this thread. Pass the Linear team, project name or verified ID, supplied objective, GitHub URL and verified Amp project. Use that skill for the repository link, required project route, Start Instructions approval and verification. Do not delegate an issue.

Report the repository URL, Amp project, Linear link, verified route and instruction source. If a step fails, check what persisted, report the first unfinished step and keep completed resources for a retry. Never delete resources as rollback.
