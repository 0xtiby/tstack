---
name: create-linear-project
description: Creates a Linear project and optionally links its repository or routes its issues to an existing Amp project. Use for Linear project setup, not for creating issues or writing a PRD.
---

# Create a Linear project

Confirm the target Linear workspace, team and project name from the request and available connections. Ask only for missing or ambiguous choices. For a draft, return the proposed settings without making changes.

1. Search Linear for the exact project name and check its teams. Reuse a matching project on the intended team. Resolve ambiguous or archived matches with the user before writing.
2. If no match exists, create the project with its name, team and any supplied objective. Add a requested repository URL as a project resource only if missing. Verify the project and team in Linear. If a write fails without a clear result, check Linear before retrying.
3. Return the Linear project link. If the user requested Amp routing, follow the steps below and report the verified target or what remains blocked.

## Optional Amp routing

A repository link alone does not configure routing. Several Linear projects can route to one Amp project.

1. Use `list_linear_agent_routing` to identify the matching Linear installation, admin access and existing Amp project in the target workspace. If any are unavailable, leave routing unchanged and explain the missing prerequisite.
2. Check the route for this Linear project ID. Keep a matching route. Ask before replacing a conflicting route, including an explicit **No Project** route.
3. Use `update_linear_agent_routing` with only the target workspace, installation and one project route using both project IDs. Preserve other routes, defaults, mode and start instructions.
4. Read the routes again and verify the exact project pair. Do not delegate an issue to test it.
