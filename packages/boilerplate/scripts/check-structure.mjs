import { readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const kebabCase = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const sourceExtensions = [
  'ts',
  'tsx',
  'js',
  'jsx',
  'mjs',
  'cjs',
  'mts',
  'cts',
  'astro',
];
const companion = /\.(test|stories)\.(?:[cm]?[jt]sx?)$/;
const ignoredDirectories = new Set([
  'node_modules',
  'dist',
  'build',
  'coverage',
  '.turbo',
  '.astro',
  '.nimbus',
  '.expo',
  '.output',
  '.cache',
  '.git',
  '.agents',
]);

function ownedFile(file) {
  const workspace = /^(apps|packages)\/[^/]+\/(.+)$/.exec(file);
  if (!workspace) return false;
  const relative = workspace[2];
  const rootSource =
    !relative.includes('/') &&
    sourceExtensions.some((extension) => relative.endsWith(`.${extension}`));
  return (
    (rootSource || /^(src|tests)\//.test(relative)) &&
    !file.split('/').some((part) => ignoredDirectories.has(part)) &&
    !file.startsWith('packages/sdk/src/generated/') &&
    file !== 'apps/web/src/routeTree.gen.ts'
  );
}

function frameworkDirectory(path) {
  // Router syntax is allowed only in the router-owned subtree, not in components.
  const name = path.split('/').at(-1);
  if (path.startsWith('apps/web/src/routes/')) {
    return /^(?:_+[a-zA-Z0-9_-]+|\$[a-zA-Z0-9_]*|\([a-zA-Z0-9_-]+\))$/.test(
      name,
    );
  }
  if (/^apps\/(website|docs)\/src\/pages\//.test(path)) {
    return (
      /^\[(?:\.\.\.)?[a-zA-Z0-9_]+\]$/.test(name) ||
      path === 'apps/docs/src/pages/og/_fonts'
    ); // Retained Nimbus social-image fonts.
  }
  return false;
}

function integrationTest(file) {
  // Coding standards reserve tests/ for assembled HTTP, SDK and MCP suites.
  // This is a location allowance, not a claim that a suite tests integration.
  if (!/\.test\.[cm]?[jt]sx?$/.test(file)) return false;
  return (
    /^(?:apps\/(?:api|mcp)|packages\/sdk)\/tests\//.test(file) ||
    // Existing Astro suites build the whole site in isolated workspaces.
    file === 'apps/website/tests/blog.test.ts' ||
    file === 'apps/website/tests/seo.test.ts'
  );
}

/** Check workspace-relative file paths; no Git index or filesystem is consulted. */
export function checkStructure(files) {
  const diagnostics = new Map();
  const inventory = new Set([...files].filter(ownedFile));
  const features = new Map();
  for (const file of inventory) {
    const feature =
      /^(apps\/(api|web|mobile)\/src\/features\/[^/]+)\/(.+)$/.exec(file);
    if (feature) {
      const modules = features.get(feature[1]) ?? new Set();
      modules.add(feature[3]);
      features.set(feature[1], modules);
    }
    const directories = file.split('/').slice(0, -1);
    for (let index = 1; index < directories.length; index++) {
      const path = directories.slice(0, index + 1).join('/');
      if (kebabCase.test(directories[index]) || frameworkDirectory(path))
        continue;
      diagnostics.set(path, {
        path,
        rule: 'directory-name',
        message:
          'Rename this custom directory to kebab-case (docs/coding-standards.md).',
      });
    }
    if (companion.test(file) && !integrationTest(file)) {
      const subject = file.replace(companion, '');
      const exists = sourceExtensions.some((extension) => {
        const candidate = `${subject}.${extension}`;
        return inventory.has(candidate) && !companion.test(candidate);
      });
      if (!exists)
        diagnostics.set(`${file}:colocation`, {
          path: file,
          rule: 'colocation',
          message:
            'Colocate this test/story with an existing source subject of the same name; tests and stories are not subjects.',
        });
    }
  }
  for (const [path, modules] of features) {
    const required = path.startsWith('apps/api/')
      ? ['.api.ts', '.schema.ts', '.handlers.ts']
      : ['index.ts'];
    const missing = required.filter(
      (surface) =>
        ![...modules].some(
          (module) =>
            !module.includes('/') &&
            (surface === 'index.ts'
              ? module === surface
              : module.endsWith(surface)),
        ),
    );
    if (missing.length)
      diagnostics.set(`${path}:feature-entrypoint`, {
        path,
        rule: 'feature-entrypoint',
        message: `Add the missing public feature surface(s) at this feature root: ${missing.join(', ')} (docs/feature-architecture.md).`,
      });
  }
  return [...diagnostics.values()].sort((a, b) =>
    a.path < b.path ? -1 : a.path > b.path ? 1 : 0,
  );
}

async function inventoryFiles(root) {
  const files = [];
  async function walk(relative, optional = false) {
    let entries;
    try {
      entries = await readdir(resolve(root, relative), { withFileTypes: true });
    } catch (error) {
      if (optional && error.code === 'ENOENT') return;
      throw error;
    }
    for (const entry of entries) {
      const path = `${relative}/${entry.name}`;
      if (entry.isDirectory()) {
        if (ignoredDirectories.has(entry.name)) continue;
        if (path === 'packages/sdk/src/generated') continue;
        // Enter workspaces, then only source and integration-test trees. This
        // deliberately avoids copied harness/docs, public assets and migrations.
        const depth = path.split('/').length;
        if (depth === 2 || depth > 3 || ['src', 'tests'].includes(entry.name)) {
          await walk(path);
        }
      } else if (entry.isFile() && ownedFile(path)) {
        files.push(path);
      }
      // Do not follow symlinks into dependencies, copied harnesses or parents.
    }
  }
  await walk('apps', true);
  await walk('packages', true);
  return files;
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const root = fileURLToPath(new URL('../', import.meta.url));
  try {
    const diagnostics = checkStructure(await inventoryFiles(root));
    for (const { path, rule, message } of diagnostics) {
      console.error(`${path} [${rule}]: ${message}`);
    }
    if (diagnostics.length) {
      console.error(
        `Structure check failed: ${diagnostics.length} violation(s).`,
      );
      process.exitCode = 1;
    } else {
      console.log('Structure check passed.');
    }
  } catch (error) {
    console.error(
      `Structure check could not inventory ${root}: ${error.message}`,
    );
    process.exitCode = 1;
  }
}
