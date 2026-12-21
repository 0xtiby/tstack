---
name: orchestrate-issues
description: Coordinates one Linear parent’s direct sub-issues in native sessions for a single PR. Use in a regular Amp project thread to start or resume delivery, not to split work or run a project.
---

# Orchestrate one delivery

Integrate here in the target repository. Never delegate the parent. Linear sessions cannot delegate to Amp: return the parent link and ask the user to start a regular project thread.

## Confirm scope

1. Read the parent, all pages of direct children, dependencies and linked PRs. Without children, use normal implementation. Check scope against parent criteria. Skip canceled work, verify completed work against the base and pause affected tasks for nested parents, human steps, cycles or external blockers.
2. Confirm one Linear project. Check `list_linear_agent_routing` targets this Amp project and prohibits worker publication. Verify Linear access, thread inspection, nesting and change retrieval. Report gaps without changing routes or visibility.
3. Show IDs, dependency order and base. Stop for plan-only requests. Confirm permission to annotate children, delegate to Amp and nest threads. Ask before publishing unless already requested.

## Dispatch once per child

1. Recheck the issue, coordinator, delegate, threads and PRs. Resume verified sessions for this delivery. Stop on unclear ownership, competing work or missing sessions after delegation. Never redispatch.
2. Parallelize independent work. Integrate prerequisites before dependents. For changes absent from the worker checkout, specify the verified source thread and exact changes to import. Block work on an unreproducible base.
3. Append `Amp coordinator: <parent issue ID> <this thread URL>`, scope and prerequisites to the child description. Delegate via `linear.save_issue` with `delegate: "Amp"`. No mention or separate thread creation.
4. Search `find_thread` by issue identifier. Match the native session’s issue UUID, owner and project, not just the title. Stop and report ambiguous or missing matches. Nest verified workers via `update_thread(thread, parent_thread)`. Confirm with `find_thread` using `parent:<this thread ID>`. Keep issue-to-thread mappings for retries.

## Integrate once per contribution

1. Call `wait_for_threads`. Read each result: idle alone proves nothing. Require complete changes, checks and reproduction steps. Route corrections to the same worker and surface approvals requiring user action there.
2. Run `download_thread_changes` per worker into separate scratch directories. Compare snapshots against the base and prior integrations, including deletions and skipped files. Merge only new worker changes, preserve local edits, resolve overlaps and retest.
3. Test parent and child criteria together, run repository checks and review the diff. Exercise UI flows and share a preview or captures. Block publication on missing or unverified work.
4. Use `create-pr` on the parent branch with parent and delivered child IDs for closure. Return one PR or draft, worker links and checks. Leave merge and closure to the reviewer and tracker automation.
