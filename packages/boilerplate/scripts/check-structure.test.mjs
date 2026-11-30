import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkStructure } from './check-structure.mjs';

test('reports each non-kebab custom directory once, in deterministic order', () => {
  const files = [
    'apps/web/src/components/BadName/Deep_Nest/button.tsx',
    'apps/web/src/components/BadName/other.tsx',
    'packages/billing/src/BadFolder/catalog.ts',
    'apps/web/src/components/good-name/button.tsx',
  ];
  const diagnostics = checkStructure(files);
  assert.deepEqual(
    diagnostics.map(({ path, rule }) => ({ path, rule })),
    [
      { path: 'apps/web/src/components/BadName', rule: 'directory-name' },
      {
        path: 'apps/web/src/components/BadName/Deep_Nest',
        rule: 'directory-name',
      },
      { path: 'packages/billing/src/BadFolder', rule: 'directory-name' },
    ],
  );
  assert.deepEqual(checkStructure([...files].reverse()), diagnostics);
});

test('preserves framework paths while ignoring only non-owned and generated inventory', () => {
  assert.deepEqual(
    checkStructure([
      'apps/web/src/routes/_authenticated/$accountId/index.tsx',
      'apps/web/src/routes/__root.tsx',
      'apps/website/src/pages/blog/[...slug]/index.astro',
      'apps/docs/src/pages/og/_fonts/Inter-Medium.ttf',
      'apps/docs/src/pages/[...slug]/index.md.ts',
      'apps/docs/src/components/ui/toc/MobileTOC.astro',
      'apps/mobile/App.tsx',
      'packages/sdk/src/generated/BadName/model.ts',
      'apps/web/src/routeTree.gen.ts',
      'apps/web/node_modules/BadName/src/file.ts',
      'apps/web/src/node_modules/BadName/file.ts',
      'apps/web/src/dist/BadName/file.ts',
      'apps/web/dist/BadName/file.ts',
      'packages/harness/templates/default/apps/web/src/BadName/file.ts',
      'docs/BadName/file.ts',
      '.agents/BadName/file.ts',
    ]),
    [],
  );
  assert.deepEqual(
    checkStructure([
      'apps/web/src/routes/BadName/index.tsx',
      'apps/website/src/components/[BadName]/file.astro',
      'apps/docs/src/components/BadName/file.astro',
      'packages/billing/src/generated/BadName/file.ts',
    ]).map(({ path }) => path),
    [
      'apps/docs/src/components/BadName',
      'apps/web/src/routes/BadName',
      'apps/website/src/components/[BadName]',
      'packages/billing/src/generated/BadName',
    ],
  );
});

test('requires a real same-directory subject for tests and stories, not another test or story', () => {
  const valid = [
    'apps/web/src/components/button.tsx',
    'apps/web/src/components/button.test.ts',
    'apps/web/src/components/button.stories.tsx',
    'apps/web/src/lib/theme-init.js',
    'apps/web/src/lib/theme-init.test.ts',
    'packages/billing/src/catalog.ts',
    'packages/billing/src/catalog.test.ts',
  ];
  assert.deepEqual(checkStructure(valid), []);
  const unpaired = [
    'apps/web/src/components/other.stories.tsx',
    'apps/web/src/components/other.test.tsx',
    'apps/web/src/components/button.test.stories.tsx',
    'apps/web/src/components/button.stories.test.tsx',
    'apps/web/src/components/nested/button.test.tsx',
    'apps/web/src/components/nested/button.stories.tsx',
    'apps/mobile/src/components/button.test.tsx',
  ];
  const diagnostics = checkStructure([...valid, ...unpaired]);
  assert.deepEqual(
    diagnostics.map(({ path }) => path),
    [...unpaired].sort(),
  );
  assert.ok(
    diagnostics.every(
      ({ rule, message }) =>
        rule === 'colocation' && message.includes('subject'),
    ),
  );
});

test('allows documented assembled integration suites and their support, but not stories or arbitrary tests folders', () => {
  assert.deepEqual(
    checkStructure([
      'apps/api/tests/account.test.ts',
      'apps/api/tests/nested/http.test.ts',
      'apps/api/tests/fixtures/d1-worker.ts',
      'apps/api/tests/api-process.ts',
      'apps/mcp/tests/server.test.ts',
      'packages/sdk/tests/sdk.test.ts',
      'apps/website/tests/blog.test.ts',
      'apps/website/tests/seo.test.ts',
      'apps/web/src/test/setup.ts',
      'apps/web/src/components/fixtures/account.ts',
    ]),
    [],
  );
  const invalid = [
    'apps/web/tests/button.test.tsx',
    'apps/web/src/tests/button.test.tsx',
    'packages/billing/tests/catalog.test.ts',
    'apps/website/tests/button.test.ts',
    'apps/api/tests/button.stories.tsx',
  ];
  assert.deepEqual(
    checkStructure(invalid).map(({ path }) => path),
    invalid.sort(),
  );
});

test('requires public surfaces only for features that exist, without services or repositories', () => {
  const files = [
    'apps/web/src/features/account/components/account.tsx',
    'apps/web/src/features/account/components/index.ts',
    'apps/mobile/src/features/billing/billing.tsx',
    'apps/mobile/src/features/billing/index.tsx',
    'apps/api/src/features/projects/project.schema.ts',
    'apps/api/src/features/projects/projects.api.ts',
    'apps/api/src/features/projects/internal/projects.handlers.ts',
  ];
  assert.deepEqual(
    checkStructure(files).map(({ path, rule }) => ({ path, rule })),
    [
      { path: 'apps/api/src/features/projects', rule: 'feature-entrypoint' },
      { path: 'apps/mobile/src/features/billing', rule: 'feature-entrypoint' },
      { path: 'apps/web/src/features/account', rule: 'feature-entrypoint' },
    ],
  );
  assert.deepEqual(
    checkStructure([
      ...files,
      'apps/web/src/features/account/index.ts',
      'apps/mobile/src/features/billing/index.ts',
      'apps/api/src/features/projects/projects.handlers.ts',
      'apps/api/src/features/system/system.api.ts',
      'apps/api/src/features/system/system.schema.ts',
      'apps/api/src/features/system/system.handlers.ts',
      'apps/website/src/features/content/card.astro',
    ]),
    [],
  );
  assert.deepEqual(checkStructure(['apps/web/src/router.tsx']), []);
  const diagnostics = checkStructure([
    'apps/api/src/features/new-feature/implementation.ts',
  ]);
  assert.equal(diagnostics.length, 1);
  for (const surface of ['.api.ts', '.schema.ts', '.handlers.ts']) {
    assert.ok(diagnostics[0].message.includes(surface));
  }
});

test('checks root-level workspace source such as shared ESLint modules and Expo entrypoints', () => {
  assert.deepEqual(
    checkStructure([
      'packages/eslint-config/index.js',
      'packages/eslint-config/index.test.js',
      'apps/mobile/App.tsx',
      'apps/mobile/App.test.tsx',
      'apps/web/vite.config.ts',
    ]),
    [],
  );
  assert.deepEqual(
    checkStructure([
      'packages/eslint-config/missing.test.js',
      'apps/mobile/missing.stories.tsx',
    ]).map(({ path }) => path),
    [
      'apps/mobile/missing.stories.tsx',
      'packages/eslint-config/missing.test.js',
    ],
  );
});

test('CLI inventories untracked files without Git and resolves its workspace independently of cwd', () => {
  const script = fileURLToPath(
    new URL('./check-structure.mjs', import.meta.url),
  );
  const scratch = fileURLToPath(
    new URL('../.amp/in/orb-backup/', import.meta.url),
  );
  mkdirSync(scratch, { recursive: true });
  const workspace = mkdtempSync(join(scratch, 'structure-'));
  function write(path, text = '') {
    mkdirSync(dirname(join(workspace, path)), { recursive: true });
    writeFileSync(join(workspace, path), text);
  }
  const run = () =>
    spawnSync(
      process.execPath,
      [join(workspace, 'scripts/check-structure.mjs')],
      {
        cwd: scratch,
        encoding: 'utf8',
        env: { ...process.env, PATH: '' },
      },
    );
  try {
    write('scripts/check-structure.mjs');
    copyFileSync(script, join(workspace, 'scripts/check-structure.mjs'));
    write('apps/web/src/components/button.tsx');
    write('apps/web/src/components/button.test.tsx');
    write('packages/sdk/src/generated/BadFolder/model.test.ts');
    write('apps/web/node_modules/BadFolder/orphan.test.ts');
    const passing = run();
    assert.equal(passing.status, 0, passing.stderr);
    assert.match(passing.stdout, /Structure check passed/);

    write(
      'apps/web/src/features/new-feature/components/BadFolder/orphan.stories.tsx',
    );
    const failing = run();
    assert.equal(failing.status, 1, failing.stderr);
    assert.match(
      failing.stderr,
      /apps\/web\/src\/features\/new-feature.*index\.ts/,
    );
    assert.match(failing.stderr, /BadFolder.*directory-name/);
    assert.match(failing.stderr, /orphan\.stories\.tsx.*colocation/);
    const repeated = run();
    assert.equal(repeated.status, failing.status);
    assert.equal(repeated.stderr, failing.stderr);
    assert.equal(repeated.stdout, failing.stdout);
  } finally {
    rmSync(workspace, { recursive: true, force: true });
  }
});
