# ADR 0001: Use one Expo application for iOS, Android and Web

## Status

Accepted

## Context

TStack maintains separate product clients in TanStack Start and Expo. A feature shared across platforms requires two navigation paths and two sets of screens. Keeping Start as an optional client would still require maintaining and testing both architectures.

The Effect API already owns business rules and exposes them through the generated SDK. Astro serves public pages that need search indexing. The product client therefore has no current requirement for server-rendered HTML.

## Decision

Replace both product clients with `@tstack/app` in `apps/app`. Use Expo Router with typed routes on iOS, Android and Web. Export the Web client as a static single-page application (`output: "single"`) and serve it through Cloudflare Workers Static Assets with Alchemy. Keep the Astro sites independent.

Share feature screens and UI primitives by default. Adapt layouts to available width and use platform-specific components where interactions or device capabilities differ. Keep TanStack Query and consume the generated SDK directly on all three platforms.

## Consequences

One feature can serve all three platforms while Web and native releases remain independent. Each runtime still needs verification: a JavaScript export cannot establish native behavior.

The browser must load JavaScript and reach the API before it can display live data. We accept a potentially larger initial download and give up Start's server rendering, data preloading and query hydration. The host must serve the application shell for direct navigation and refreshes, including `/health`. Expo Router handles unknown application routes.

Revisit this decision if product pages require server rendering that Astro cannot provide, measured startup performance misses product requirements, or essential browser interactions make a separate Web client cheaper to maintain.
