---
name: create-pr
description: Drafts, opens or updates a pull request when asked to prepare or publish a PR. Use code-review for evaluating a diff.
---

# Create a Pull Request

Check the target branch and the complete proposed diff, including earlier commits. Read the linked request and repository PR template. Distinguish changes on the branch from local work that reviewers cannot see.

Use the project's template when present. Otherwise write a title naming the outcome and cover these points briefly:

- **Change:** What was wrong or missing, what changes for the caller and which decision deserves review? Link the relevant issue without promising closure for partial delivery.
- **Evidence:** Give the scenario and observed result. For a fix, compare the same case before and after when available. Include relevant screenshots for visual changes. Identify checks that could not run and what they leave unverified.
- **Merge risk:** Name affected consumers or data, whether reverting the code restores the prior behavior and any extra recovery steps. For example, reverting a writer does not convert records it already wrote.

For consolidated PRs, check each issue’s criteria against the diff. Use tracker closing syntax in the description for all and only completed issues, parent included. Linear on GitHub: `Closes ENG-100, ENG-101, ENG-102` for complete work, `Refs ENG-103` for partial work. Plain links do not request closure.

Return the draft unless publication was requested. Before opening a PR, confirm the repository and branches and check for an existing PR to avoid duplicates. When updating a PR, preserve unrelated notes and issue references. Verify the published result and return its URL. Publication does not authorize merging or changing review status.

Verify each intended PR attachment in the tracker. Flag missing or unverifiable links before review. Leave closure to merge automation.
