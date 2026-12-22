# Code Design

Keep business meaning visible and hide technical complexity behind interfaces that callers can understand without reading the implementation.

## Domain-driven design

- Use the project's vocabulary for business concepts, actions and states. Clarify ambiguous terms before encoding them in types, APIs or storage.
- Give a term one meaning within a domain boundary; separate contexts when the same term has different business meanings.
- Enforce business invariants where state changes. Use aggregates or domain events only when a real consistency rule or business fact needs them.
- Record durable terminology in `docs/context.md`. Use ADRs for decisions with lasting constraints or a tradeoff future changes must understand.

## Modules and boundaries

- Follow existing feature boundaries. Keep one business responsibility together instead of scattering its rules across callers.
- Separate business policy from transport, frameworks and providers when that separation makes behavior easier to change or test. Keep simple flows simple; do not generate layers, repositories or adapters by default.
- Adapters depend on business policy; business rules do not import infrastructure implementations.
- Keep external SDK types and technical representations at their boundary unless the project deliberately accepts that coupling.
- Introduce an abstraction when it hides a decision or business rule that callers would otherwise repeat. Similar syntax alone does not justify one.
- Avoid wrappers that only forward calls. A module should hide more complexity than its interface introduces. Judge it by how little callers must know and how few places must change when a business rule evolves.

## Interfaces

- Export the smallest contract callers need. Make dependencies, results, failure modes and constraints beyond the signature explicit, such as required ordering or configuration. Hide requirements the module can handle itself.
- Prefer names that describe behavior over boolean mode flags and internal sequencing requirements.
- Keep contracts stable; change affected callers and behavior tests together when a contract changes.
- Treat excessive test setup as design feedback. Put test seams at real system boundaries. Keep implementation-specific seams private unless callers also need that variation.
