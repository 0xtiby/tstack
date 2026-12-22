# Data Modeling

Model persisted data around actual reads, writes, ownership and invariants.

- Identify who owns each record and relationship, using stable identifiers.
- Define which changes must be atomic and where eventual consistency is acceptable.
- Validate writes at the boundary that owns the invariant.
- Store a fact once unless duplication has an explicit synchronization strategy.
- Plan compatibility, migration, backfill and recovery before changing existing persisted data. Account for old readers, writers and records during rollout.
- Collect only needed fields and define privacy, retention and deletion expectations.
- Record lasting ownership or consistency decisions in ADRs. Keep data access mechanics separate from business meaning using [code design](code-design.md).
