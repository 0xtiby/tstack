import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { checkGraph } from './check-graph.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));

async function check(files) {
  const scratch = join(root, '.amp/in/orb-backup');
  await mkdir(scratch, { recursive: true });
  const cwd = await mkdtemp(join(scratch, 'graph-'));
  try {
    const sources = {
      'package.json': '{"type":"module"}',
      'apps/web/src/index.ts': 'export {};',
      'apps/web/tsconfig.json': JSON.stringify({
        compilerOptions: {
          module: 'esnext',
          paths: { '@/*': ['./src/*'] },
        },
      }),
      'apps/docs/tsconfig.json': JSON.stringify({
        compilerOptions: { paths: { '@/*': ['./src/*'] } },
      }),
      ...files,
    };
    for (const [path, code] of Object.entries(sources)) {
      await mkdir(dirname(join(cwd, path)), { recursive: true });
      await writeFile(join(cwd, path), code);
    }
    return checkGraph(undefined, cwd);
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
}

test('rejects runtime cycles but permits a colocated type-only cycle', async () => {
  const report = await check({
    'apps/api/src/features/account/first.ts': "import './second.js';",
    'apps/api/src/features/account/second.ts': "import './first.js';",
    'apps/api/src/features/account/input.ts':
      "import type { Output } from './output.js'; export interface Input { output: Output }",
    'apps/api/src/features/account/output.ts':
      "import type { Input } from './input.js'; export interface Output { input: Input }",
    'apps/api/src/features/account/mixed.ts':
      "import './mixed-type.js'; export interface Mixed {}",
    'apps/api/src/features/account/mixed-type.ts':
      "import type { Mixed } from './mixed.js'; export type Value = Mixed;",
  });
  const cycles = report.summary.violations.filter(
    (v) => v.rule.name === 'no-runtime-cycles',
  );
  assert.equal(cycles.length, 1, JSON.stringify(report.summary));
  assert.equal(cycles[0].from, 'apps/api/src/features/account/first.ts');
  assert.equal(report.summary.error, 1);
});

test('contracts cannot indirectly reach runtime code, even through type-only imports', async () => {
  const report = await check({
    'apps/api/src/contract.ts':
      "export type { Input } from './features/account/account.schema.js';",
    'apps/api/src/features/account/account.schema.ts':
      "export type { Input } from './bridge.schema.js';",
    'apps/api/src/features/account/bridge.schema.ts':
      "export type { Input } from '../../lib/database.js';",
    'apps/api/src/lib/database.ts': 'export interface Input { value: string }',
  });
  assert.ok(
    report.summary.violations.some(
      (v) =>
        v.rule.name === 'contracts-stay-pure' &&
        v.from === 'apps/api/src/contract.ts' &&
        v.to === 'apps/api/src/lib/database.ts',
    ),
    JSON.stringify(report.summary.violations),
  );
});

test('resolves web aliases and rejects backend access hidden behind a helper', async () => {
  const report = await check({
    'apps/web/src/index.ts': "import '@/lib/bridge';",
    'apps/web/src/lib/bridge.ts': "import '../../../api/src/lib/database.js';",
    'apps/api/src/lib/database.ts': 'export {};',
  });
  assert.ok(
    report.summary.violations.some(
      (v) =>
        v.rule.name === 'consumers-cannot-reach-api' &&
        v.from === 'apps/web/src/index.ts' &&
        v.to === 'apps/api/src/lib/database.ts',
    ),
    JSON.stringify(report.summary.violations),
  );
  assert.equal(
    report.modules.find((m) => m.source === 'apps/web/src/index.ts')
      .dependencies[0].resolved,
    'apps/web/src/lib/bridge.ts',
  );
});

test('rejects feature cycles even when the individual modules are acyclic', async () => {
  const report = await check({
    'apps/web/src/features/account/components/read.ts':
      "import '../../billing/screens/read';",
    'apps/web/src/features/billing/screens/read.ts': 'export {};',
    'apps/web/src/features/billing/components/write.ts':
      "import '../../account/screens/write';",
    'apps/web/src/features/account/screens/write.ts': 'export {};',
  });
  assert.ok(
    report.summary.violations.some((v) => v.rule.name === 'no-feature-cycles'),
    JSON.stringify(report.summary.violations),
  );
  assert.ok(
    report.summary.violations.every((v) => v.rule.name !== 'no-runtime-cycles'),
  );
});

test('unresolved imports fail rather than silently removing edges from the graph', async () => {
  const report = await check({
    'apps/web/src/index.ts': "import '@/lib/missing';",
  });
  assert.ok(
    report.summary.violations.some((v) => v.rule.name === 'no-unresolved'),
    JSON.stringify(report.summary.violations),
  );
});

test('identical aliases resolve within their own app and only exact framework virtual modules are exempt', async () => {
  const report = await check({
    'apps/web/src/index.ts': "import '@/lib/identity';",
    'apps/web/src/lib/identity.ts': 'export const owner = "web";',
    'apps/docs/src/index.ts':
      "import '@/lib/identity'; import 'virtual:nimbus/config'; import 'astro:content'; import 'virtual:nimbus/typo';",
    'apps/docs/src/lib/identity.ts': 'export const owner = "docs";',
  });
  for (const app of ['web', 'docs']) {
    const module = report.modules.find(
      (m) => m.source === `apps/${app}/src/index.ts`,
    );
    assert.ok(
      module.dependencies.some(
        (d) => d.resolved === `apps/${app}/src/lib/identity.ts`,
      ),
    );
  }
  assert.equal(
    report.summary.error,
    1,
    JSON.stringify(report.summary.violations),
  );
  assert.equal(report.summary.violations[0].to, 'virtual:nimbus/typo');
});

test('applications cannot import one another, including through a shared package', async () => {
  const report = await check({
    'apps/mobile/src/index.ts': "import '../../../packages/shared/src/bridge';",
    'packages/shared/src/bridge.ts':
      "export * from '../../../apps/web/src/ui';",
    'apps/web/src/ui.ts': 'export const value = 1;',
  });
  assert.ok(
    report.summary.violations.some(
      (v) =>
        v.rule.name === 'no-cross-app-dependencies' &&
        v.from === 'apps/mobile/src/index.ts' &&
        v.to === 'apps/web/src/ui.ts',
    ),
    JSON.stringify(report.summary.violations),
  );
});

test('consumers cannot reach a database hidden behind a shared helper', async () => {
  const report = await check({
    'apps/web/src/index.ts': "import '../../../packages/shared/src/storage';",
    'packages/shared/src/storage.ts': "import 'node:sqlite';",
  });
  assert.ok(
    report.summary.violations.some(
      (v) =>
        v.rule.name === 'consumers-cannot-reach-database' &&
        v.from === 'apps/web/src/index.ts' &&
        v.to === 'node:sqlite',
    ),
    JSON.stringify(report.summary.violations),
  );
});

test('auth composes the billing lifecycle policy, not the whole billing service', async () => {
  const report = await check({
    'apps/api/src/lib/auth.ts':
      "import '../features/billing/billing.lifecycle.js'; import '../features/billing/billing.service.js';",
    'apps/api/src/features/billing/billing.lifecycle.ts':
      "import './billing-provider.js';",
    'apps/api/src/features/billing/billing-provider.ts': 'export {};',
    'apps/api/src/features/billing/billing.service.ts': 'export {};',
  });
  const violations = report.summary.violations.filter(
    (v) => v.rule.name === 'auth-billing-lifecycle-only',
  );
  assert.equal(violations.length, 1, JSON.stringify(report.summary.violations));
  assert.equal(
    violations[0].to,
    'apps/api/src/features/billing/billing.service.ts',
  );
});

test('structural feature cycles include types without rejecting a diamond DAG or technical composition', async () => {
  const report = await check({
    'apps/web/src/features/account/input.ts':
      "import type { Value } from '../billing/output'; export type Input = Value;",
    'apps/web/src/features/billing/output.ts': 'export type Value = string;',
    'apps/web/src/features/billing/input.ts':
      "import type { Value } from '../account/output'; export type Input = Value;",
    'apps/web/src/features/account/output.ts': 'export type Value = number;',
    'apps/mobile/src/features/root/index.ts':
      "import '../left'; import '../right';",
    'apps/mobile/src/features/left/index.ts': "import '../leaf';",
    'apps/mobile/src/features/right/index.ts': "import '../leaf';",
    'apps/mobile/src/features/leaf/index.ts': 'export {};',
    'apps/api/src/contract.ts':
      "export * from './features/account/account.api.js'; export * from './features/billing/billing.api.js';",
    'apps/api/src/features/account/account.api.ts': 'export const account = 1;',
    'apps/api/src/features/billing/billing.api.ts': 'export const billing = 2;',
    'apps/api/src/features/account/account.handlers.ts':
      "import '../../contract.js';",
    'apps/api/src/features/billing/billing.handlers.ts':
      "import '../../contract.js';",
  });
  const cycles = report.summary.violations.filter(
    (v) => v.rule.name === 'no-feature-cycles',
  );
  assert.equal(cycles.length, 1, JSON.stringify(report.summary.violations));
  assert.deepEqual(cycles[0].cycle, [
    'apps/web/src/features/account',
    'apps/web/src/features/billing',
    'apps/web/src/features/account',
  ]);
  assert.ok(
    report.summary.violations.every((v) => v.rule.name !== 'no-runtime-cycles'),
  );
});
