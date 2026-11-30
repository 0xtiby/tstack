import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));

function sourcePaths(cwd) {
  const paths = [];
  for (const group of ['apps', 'packages']) {
    if (!existsSync(resolve(cwd, group))) continue;
    for (const entry of readdirSync(resolve(cwd, group), {
      withFileTypes: true,
    })) {
      const source = `${group}/${entry.name}/src`;
      if (entry.isDirectory() && existsSync(resolve(cwd, source)))
        paths.push(source);
    }
  }
  if (existsSync(resolve(cwd, 'apps/mobile/App.tsx')))
    paths.push('apps/mobile/App.tsx');
  return paths.sort();
}

function feature(path) {
  return /^(apps\/[^/]+\/src\/features\/[^/]+)\//.exec(path)?.[1];
}

// Aggregate direct feature-to-feature edges, including types. Technical
// composition (e.g. the API's combined contract) is not itself a feature edge.
// Module-level cycles alone miss mutually dependent features with distinct files.
function featureCycles(modules) {
  const graph = new Map();
  for (const module of modules) {
    const from = feature(module.source);
    if (!from) continue;
    const edges = graph.get(from) ?? new Set();
    for (const dependency of module.dependencies) {
      const to = feature(dependency.resolved);
      if (to && to !== from) edges.add(to);
    }
    graph.set(from, edges);
  }
  const visited = new Set();
  const stack = [];
  const violations = [];
  function visit(from) {
    const cycleStart = stack.indexOf(from);
    if (cycleStart !== -1) {
      violations.push({
        from: stack.at(-1),
        to: from,
        rule: { name: 'no-feature-cycles', severity: 'error' },
        cycle: [...stack.slice(cycleStart), from],
      });
      return;
    }
    if (visited.has(from)) return;
    visited.add(from);
    stack.push(from);
    for (const to of [...(graph.get(from) ?? [])].sort()) visit(to);
    stack.pop();
  }
  for (const from of [...graph.keys()].sort()) visit(from);
  return violations;
}

export function checkGraph(paths, cwd = root) {
  const result = spawnSync(
    process.execPath,
    [
      resolve(
        root,
        'node_modules/dependency-cruiser/bin/dependency-cruiser.mjs',
      ),
      '-c',
      resolve(root, '.dependency-cruiser.cjs'),
      '-T',
      'json',
      ...(paths ?? sourcePaths(cwd)),
    ],
    { cwd, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 },
  );
  if (result.error) throw result.error;
  if (result.status !== 0 && result.status !== 1) {
    throw new Error(
      result.stderr || `dependency-cruiser exited ${result.status}`,
    );
  }
  const report = JSON.parse(result.stdout);
  const cycles = featureCycles(report.modules);
  report.summary.violations.push(...cycles);
  report.summary.error += cycles.length;
  return report;
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  try {
    const report = checkGraph();
    for (const violation of report.summary.violations) {
      console.error(
        `${violation.rule.name}: ${violation.from} → ${violation.to}`,
      );
      if (violation.cycle) console.error(JSON.stringify(violation.cycle));
    }
    console.log(
      `Dependency graph: ${report.summary.error} error(s), ${report.modules.length} modules.`,
    );
    if (report.summary.error) process.exitCode = 1;
  } catch (error) {
    console.error(`Dependency graph check failed: ${error.message}`);
    process.exitCode = 1;
  }
}
