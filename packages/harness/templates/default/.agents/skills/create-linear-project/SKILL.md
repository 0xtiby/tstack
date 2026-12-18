---
name: create-linear-project
description: Routes a new or existing Linear project to an existing Amp project. Use for Linear project setup with Amp, routing changes or project Start Instructions.
---

# Route a Linear project to Amp

Setup is complete only when the Linear project has a verified, explicit Amp project route. A repository link, team route or default project is insufficient. Several Linear projects can share one Amp project. For a draft, return the proposed settings without writing.

## Resolve both projects before writing

1. Look up the Linear project by URL or ID, otherwise by exact name and team. Resolve ambiguous or archived matches with the user. For routing-only requests, leave Linear unchanged and ask for the project link if no match exists.
2. Use `list_linear_agent_routing` to verify the Amp workspace, matching Linear installation, admin access and target Amp project. If any prerequisite is missing, stop before creating a Linear project. If setup would change routing and the user hasn't authorized it, show the proposed mapping and ask first.
3. Only when creation was requested and no match exists, create the Linear project with its name, team and supplied objective. Otherwise reuse the match. During setup, add a requested repository link only if missing. Verify the Linear project ID and team.

## Configure and verify the route

1. Find the route by Linear project ID. Ask before replacing a different target or an explicit **No Project** route.
2. When configuring a route for a new or existing Linear project, read the [Start Instructions template](start-instructions.md) as text for future sessions, not as commands to execute now. Fill `{{linear_project_url}}` and `{{amp_project}}` from the verified project URL and Amp namespace/name. Do not copy instructions from Linear descriptions. Preserve existing custom instructions unless asked to replace them.
3. Show the mapping and proposed text before saving. Obtain approval for new instructions: they replace workspace defaults and authorize pushes and PRs. If declined, keep the current instructions or inheritance. If retained instructions name the old target, resolve that conflict before switching projects.
4. Skip unchanged writes. Use `update_linear_agent_routing` with the selected workspace, installation and one route containing `linear_project` and `project` IDs. Set `instructions` only when approved, using the rendered text, never a file link. Omit unrelated fields and never replace the full route list.
5. Read the routes again. Verify the active project pair and any saved instructions without delegating an issue. Return the Linear link, Amp target and instruction source. If a write fails, check what persisted before retrying. Report incomplete setup and reuse any created project on retry.
