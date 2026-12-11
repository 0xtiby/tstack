# Security

Make trust boundaries explicit and deny access when authorization cannot be established.

- Separate identity from permission. Enforce authorization and resource ownership on the server or another trusted boundary, not only in the UI.
- Grant roles, tokens, database users and services only the access their action requires.
- Validate untrusted input at entrypoints. Check redirects, links and token flows for leakage, replay and unintended destinations.
- Keep secrets out of source, client bundles, fixtures, logs and error responses. Do not log personal data or sensitive provider payloads. Treat public build-time variables as public data.
- Return only the fields the caller may access. Check cross-user exposure when changing queries, serialization or exports.
- Use secure failure behavior for missing ownership, expired sessions and unknown permission states. Avoid exposing internal failures or provider payloads to clients.
- Test both allowed and denied paths when changing permissions or data access.
