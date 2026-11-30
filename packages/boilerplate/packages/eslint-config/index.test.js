import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { Linter } from 'eslint';
import config from './index.js';

const root = fileURLToPath(new URL('../../', import.meta.url));
const linter = new Linter({ cwd: root });

function messages(filename, code = 'export {};') {
  return linter.verify(code, config, { filename: `${root}${filename}` });
}

test('custom source filenames use kebab-case', () => {
  const result = messages('apps/web/src/components/AccountCard.tsx');
  assert.ok(
    result.some((message) => message.ruleId === 'tstack/source-filename'),
  );
});

test('relative cross-feature imports cannot reach frontend internals', () => {
  const result = messages(
    'apps/web/src/features/account/components/account-screen.tsx',
    "export { BillingPanel } from '../../billing/components/billing-panel.js';",
  );
  assert.ok(result.some((message) => message.messageId === 'frontendFeature'));
});

const invalidEdges = [
  [
    'web feature alias',
    'apps/web/src/features/account/account-screen.tsx',
    '@/features/billing/components/billing-panel',
    'frontendFeature',
  ],
  [
    'route deep import',
    'apps/web/src/routes/_authenticated.tsx',
    '../features/account/components/account-screen',
    'frontendFeature',
  ],
  [
    'native feature',
    'apps/mobile/src/features/account/account-screen.tsx',
    '../authentication/screens/auth-screen.js',
    'frontendFeature',
  ],
  [
    'API auth access owned by account',
    'apps/api/src/features/billing/billing.handlers.ts',
    '../account/current-user.js',
    'apiFeature',
  ],
  [
    'API private billing service',
    'apps/api/src/features/account/account.handlers.ts',
    '../billing/billing.service.js',
    'apiFeature',
  ],
  [
    'web API relative import',
    'apps/web/src/lib/leak.ts',
    '../../../api/src/features/billing/billing.service.js',
    'backend',
  ],
  [
    'web API root import',
    'apps/web/src/lib/leak.ts',
    '../../../api',
    'backend',
  ],
  [
    'web API alias traversal',
    'apps/web/src/lib/leak.ts',
    '@/../../api/src/lib/database.js',
    'backend',
  ],
  [
    'web API queried package',
    'apps/web/src/lib/leak.ts',
    '@tstack/api?raw',
    'backend',
  ],
  [
    'web database queried import',
    'apps/web/src/lib/leak.ts',
    'bun:sqlite?raw',
    'backend',
  ],
  [
    'native API package',
    'apps/mobile/src/lib/leak.ts',
    '@tstack/api/contract',
    'backend',
  ],
  [
    'MCP API relative import',
    'apps/mcp/src/tools/leak.ts',
    '../../../api/src/lib/database.js',
    'backend',
  ],
  [
    'SDK API relative import',
    'packages/sdk/src/leak.ts',
    '../../../apps/api/src/lib/auth.js',
    'backend',
  ],
  [
    'SDK backend package',
    'packages/sdk/src/leak.ts',
    '@tstack/backend',
    'backend',
  ],
  [
    'primitive feature',
    'apps/web/src/components/ui/button.tsx',
    '@/features/billing',
    'primitive',
  ],
  [
    'primitive relative auth client',
    'apps/web/src/components/ui/button.tsx',
    '../../lib/auth-client',
    'primitive',
  ],
  [
    'primitive SDK',
    'apps/web/src/components/ui/button.tsx',
    '@tstack/sdk/react',
    'primitive',
  ],
  [
    'primitive catalog',
    'apps/web/src/components/ui/button.tsx',
    '@tstack/billing',
    'primitive',
  ],
  [
    'primitive wallet',
    'apps/web/src/components/ui/button.tsx',
    '@rainbow-me/rainbowkit',
    'primitive',
  ],
  [
    'contract service',
    'apps/api/src/contract.ts',
    './features/billing/billing.service.js',
    'pure',
  ],
  ['contract auth', 'apps/api/src/contract.ts', './lib/auth.js', 'pure'],
  [
    'schema auth access',
    'apps/api/src/features/account/account.schema.ts',
    '../../lib/auth-access.js',
    'pure',
  ],
  [
    'API handler',
    'apps/api/src/features/account/account.api.ts',
    './account.handlers.js',
    'pure',
  ],
  [
    'schema database',
    'apps/api/src/features/billing/billing.schema.ts',
    'effect/sql',
    'pure',
  ],
  [
    'shared pure errors',
    'apps/api/src/lib/http-errors.ts',
    './database.js',
    'pure',
  ],
  [
    'schema runtime dependency',
    'apps/api/src/features/account/account.schema.ts',
    'better-auth',
    'pure',
  ],
];

const importForms = [
  ['import', (specifier) => `import ${JSON.stringify(specifier)};`],
  [
    'named re-export',
    (specifier) => `export { value } from ${JSON.stringify(specifier)};`,
  ],
  [
    'star re-export',
    (specifier) => `export * from ${JSON.stringify(specifier)};`,
  ],
  [
    'literal dynamic import',
    (specifier) => `void import(${JSON.stringify(specifier)});`,
  ],
];

for (const [name, filename, specifier, messageId] of invalidEdges) {
  for (const [form, code] of importForms) {
    test(`${name}: rejects ${form}`, () => {
      const result = messages(filename, code(specifier));
      assert.equal(
        result.some((message) => message.fatal),
        false,
        JSON.stringify(result),
      );
      assert.ok(
        result.some(
          (message) =>
            message.ruleId === 'tstack/import-boundaries' &&
            message.messageId === messageId,
        ),
        JSON.stringify(result),
      );
    });
  }
}

for (const dependency of [
  'bun:sqlite',
  'node:sqlite',
  'better-sqlite3',
  'sqlite3',
  'kysely',
  'drizzle-orm/sqlite-core',
  '@libsql/client',
  '@prisma/client',
  '@effect/sql-sqlite-bun',
  '@alchemy.run/sql',
  'effect/sql',
]) {
  for (const owner of [
    'apps/web',
    'apps/mobile',
    'apps/website',
    'apps/mcp',
    'packages/sdk',
  ]) {
    test(`${owner} rejects database dependency ${dependency}`, () => {
      assert.ok(
        messages(`${owner}/src/leak.ts`, `import '${dependency}';`).some(
          (message) => message.messageId === 'backend',
        ),
      );
    });
  }
}

const validEdges = [
  [
    'web public feature root',
    'apps/web/src/features/account/account-screen.tsx',
    '../billing',
  ],
  [
    'web public feature index ESM',
    'apps/web/src/routes/index.tsx',
    '@/features/account/index.js',
  ],
  [
    'web public feature index TS',
    'apps/web/src/routes/index.tsx',
    '@/features/account/index.ts',
  ],
  [
    'web public alias root',
    'apps/web/src/features/account/account-screen.tsx',
    '@/features/billing',
  ],
  [
    'same feature implementation test',
    'apps/web/src/features/account/account-screen.test.tsx',
    './account-screen.js',
  ],
  ['SDK transport', 'apps/web/src/lib/api-proxy.server.ts', '@tstack/sdk'],
  [
    'official auth client',
    'apps/mobile/src/lib/auth-client.ts',
    'better-auth/react',
  ],
  ['MCP SDK', 'apps/mcp/src/tools/api-health.tool.ts', '@tstack/sdk'],
  ['SDK own fetcher', 'packages/sdk/src/index.ts', './fetcher.js'],
  [
    'primitive class helper',
    'apps/web/src/components/ui/button.tsx',
    '@/lib/utils',
  ],
  [
    'primitive relative sibling',
    'apps/web/src/components/ui/dialog.tsx',
    './button.js',
  ],
  ['primitive React', 'apps/web/src/components/ui/button.tsx', 'react'],
  [
    'primitive Radix',
    'apps/web/src/components/ui/button.tsx',
    '@radix-ui/react-slot',
  ],
  [
    'API technical auth',
    'apps/api/src/features/billing/billing.handlers.ts',
    '../../lib/auth-access.js',
  ],
  [
    'API public schema',
    'apps/api/src/features/billing/billing.api.ts',
    '../account/account.schema.js',
  ],
  [
    'API public contract',
    'apps/api/src/features/account/account.handlers.ts',
    '../billing/billing.api.js',
  ],
  [
    'API public handlers',
    'apps/api/src/features/account/account.handlers.ts',
    '../billing/billing.handlers.js',
  ],
  [
    'API public lifecycle',
    'apps/api/src/features/account/account.handlers.ts',
    '../billing/billing.lifecycle.js',
  ],
  [
    'API auth lifecycle composition',
    'apps/api/src/lib/auth.ts',
    '../features/billing/billing.lifecycle.js',
  ],
  [
    'API host service composition',
    'apps/api/src/server.ts',
    './features/billing/billing.service.js',
  ],
  [
    'API same-feature test',
    'apps/api/src/features/billing/billing.service.test.ts',
    './billing.service.js',
  ],
  ['API database implementation', 'apps/api/src/lib/database.ts', 'effect/sql'],
  [
    'contract feature composition',
    'apps/api/src/contract.ts',
    './features/account/account.api.js',
  ],
  [
    'contract shared pure errors',
    'apps/api/src/contract.ts',
    './lib/http-errors.js',
  ],
  ['contract Effect HTTP', 'apps/api/src/contract.ts', 'effect/http-api'],
  [
    'schema Effect',
    'apps/api/src/features/account/account.schema.ts',
    'effect',
  ],
  [
    'schema Effect Schema',
    'apps/api/src/features/account/account.schema.ts',
    'effect/Schema',
  ],
  [
    'infra composition',
    'packages/infra/src/runtime.ts',
    '../../../apps/api/src/features/billing/billing-provider.js',
  ],
];

for (const [name, filename, specifier] of validEdges) {
  for (const [form, code] of importForms) {
    test(`${name}: permits ${form}`, () => {
      assert.deepEqual(messages(filename, code(specifier)), []);
    });
  }
}

for (const filename of [
  'apps/web/src/components/account-card.tsx',
  'apps/web/src/features/account/use-account.query.test.ts',
  'apps/web/src/routes/__root.tsx',
  'apps/web/src/routes/_authenticated.account.tsx',
  'apps/web/src/routes/api.$.ts',
  'apps/mobile/App.tsx',
  'apps/website/src/pages/[...slug].astro',
  'apps/docs/src/pages/[...slug]/index.md.ts',
  'apps/docs/src/components/ConnectMcp.astro',
  'apps/docs/src/components/ui/toc/TOC.astro',
  'apps/docs/src/layouts/DocsLayout.astro',
  'apps/website/src/components/pricing.astro',
  'apps/web/vite.config.ts',
]) {
  test(`permits conventional/framework filename ${filename}`, () => {
    assert.deepEqual(messages(filename), []);
  });
}

for (const filename of [
  'apps/website/src/components/Pricing.astro',
  'apps/web/src/components/use_Account.ts',
  'apps/web/src/components/Button.tsx',
  'apps/web/src/lib/__root.ts',
  'apps/docs/src/components/CustomWidget.astro',
  'apps/api/tests/AccountFlow.test.ts',
]) {
  test(`rejects custom non-kebab filename ${filename}`, () => {
    assert.ok(
      messages(filename).some((message) => message.messageId === 'kebab'),
    );
  });
}

for (const filename of [
  'packages/sdk/src/generated/GetAccount.ts',
  'apps/web/src/routeTree.gen.ts',
  'apps/web/dist/BadName.ts',
  'apps/mobile/.expo/BadName.ts',
]) {
  test(`preserves generated/build ignore ${filename}`, () => {
    const result = messages(filename, "import '@tstack/api';");
    assert.equal(
      result.some((message) => message.ruleId?.startsWith('tstack/')),
      false,
    );
  });
}

test('typed API runtime imports are not a purity escape hatch', () => {
  assert.ok(
    messages(
      'apps/api/src/features/account/account.api.ts',
      "export type { Auth } from '../../lib/auth.js';",
    ).some((message) => message.messageId === 'pure'),
  );
});

test('framework processor script names are not custom source filenames', () => {
  const result = linter.verify(
    'export {};',
    [
      ...config,
      {
        files: ['**/*.astro'],
        processor: {
          preprocess: (text) => [{ text, filename: '0_0.js' }],
          postprocess: (lists) => lists.flat(),
        },
      },
    ],
    { filename: `${root}apps/website/src/components/email-capture.astro` },
  );
  assert.deepEqual(result, []);
});
