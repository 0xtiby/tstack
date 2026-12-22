---
name: create-linear-project
description: Routes a new or existing Linear project to an existing Amp project. Use for setup, routing changes or project Start Instructions.
---

# Route a Linear project to Amp

Require an explicit project route. Repository links, team routes and defaults do not qualify. Multiple Linear projects may share an Amp target. For drafts, propose settings without writing.

## Verify before writing

1. Match Linear by URL or ID, otherwise exact name and team. Ask about ambiguous or archived matches. For routing only, leave Linear unchanged and request a link if unmatched.
2. Use `list_linear_agent_routing` with `include_choices: true`. Verify workspace, Linear installation, admin access and Amp target before creation. Stop on missing prerequisites. Show the mapping and obtain any missing routing approval first.
3. Match routes by Linear project ID. Default new routes to `agent_mode: openai/gpt-6.2-sol` unless specified. On existing routes omit `agent_mode` unless asked to change it, preserving inheritance. Ask for an alternative if unavailable. Never change workspace defaults.
4. Reuse matches. Create only on request when unmatched, using name, team and supplied objective. Add requested repository links only if missing. Verify project ID and team.

## Apply one route

1. Ask before replacing another target or **No Project**. Render the [Start Instructions template](start-instructions.md) for future sessions only. Fill `{{linear_project_url}}` and `{{amp_project}}` with the verified URL and Amp namespace/name. Never import instructions from Linear descriptions.
2. Show mapping, model and proposed text. Preserve custom instructions unless replacement was requested. Require approval: new instructions override defaults and authorize pushes and PRs only for independent work. If declined, retain current text or inheritance. Resolve stale target references before switching.
3. Skip unchanged writes. Call `update_linear_agent_routing` for the selected workspace and installation with one route (`linear_project` and `project` IDs). Include only approved rendered `instructions`, never a link. Omit unrelated fields and never replace the route list.
4. Reread and verify the project pair, model and saved instructions without delegation. Return the Linear link, Amp target, model and instruction source. On failure, report partial setup, check persisted state and reuse created projects before retrying.
