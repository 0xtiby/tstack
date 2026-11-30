const contracts =
  '^apps/api/src/(?:contract|lib/http-errors|features/.+\\.(?:api|schema))\\.ts$';

module.exports = {
  forbidden: [
    {
      name: 'no-unresolved',
      severity: 'error',
      from: {},
      // These exact modules are supplied by Astro/Nimbus at build time.
      to: {
        couldNotResolve: true,
        pathNot:
          '^(?:astro:content|astro:config/server|virtual:nimbus/config)$',
      },
    },
    {
      name: 'no-runtime-cycles',
      severity: 'error',
      from: {},
      to: { circular: true, viaOnly: { dependencyTypesNot: ['type-only'] } },
    },
    {
      name: 'contracts-stay-pure',
      severity: 'error',
      from: { path: contracts },
      to: { path: '^apps/api/src/', pathNot: contracts, reachable: true },
    },
    {
      name: 'consumers-cannot-reach-api',
      severity: 'error',
      from: {
        path: '^(?:apps/(?:web|mobile|website|docs|mcp)/|packages/sdk/)',
      },
      to: { path: '^apps/api/', reachable: true },
    },
    {
      name: 'no-cross-app-dependencies',
      severity: 'error',
      from: { path: '^apps/([^/]+)/' },
      to: { path: '^apps/(?!$1/)[^/]+/', reachable: true },
    },
    {
      name: 'auth-billing-lifecycle-only',
      severity: 'error',
      from: { path: '^apps/api/src/lib/auth\\.ts$' },
      to: {
        path: '^apps/api/src/features/billing/',
        pathNot: '^apps/api/src/features/billing/billing\\.lifecycle\\.ts$',
      },
    },
    {
      name: 'consumers-cannot-reach-database',
      severity: 'error',
      from: {
        path: '^(?:apps/(?:web|mobile|website|docs|mcp)/|packages/sdk/)',
      },
      to: {
        path: '^(?:bun:sqlite|node:sqlite)$|(?:^|/)node_modules/(?:better-sqlite3|sqlite3?|kysely|drizzle-orm|@libsql/client|@prisma/client|@alchemy\\.run/sql|@effect/sql[^/]*|effect/(?:dist/|src/)?sql)(?:/|$)',
        reachable: true,
      },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    tsPreCompilationDeps: 'specify',
    webpackConfig: {
      fileName: require.resolve('./scripts/graph-resolver.cjs'),
    },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['types', 'import', 'require', 'node', 'default'],
    },
  },
};
