---
name: technical-research
description: Investigates external technical questions using primary sources when a decision depends on API behavior, version compatibility or a provider constraint.
---

# Technical Research

Start with the decision and the versions, platform or configuration that could change the answer. Check project manifests and lockfiles before assuming the latest release applies.

1. Find the source that owns each claim: a specification, official documentation, release notes or implementation at the relevant revision. Use secondary sources to locate originals.
2. Check whether each source covers the actual project conditions. If sources conflict, distinguish documented guarantees from observed behavior and identify the versions involved.
3. When a small local check can resolve the difference, report its inputs, result and limits. If evidence is unavailable, state what remains unknown and how to verify it.

Lead with the answer and its consequence for the project. Cite each decisive claim next to the relevant link or revision. Label inferences explicitly. Save a note only when requested, following the project's documentation conventions.
