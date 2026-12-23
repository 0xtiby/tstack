#!/usr/bin/env bash
set -euo pipefail

# The orb's system Node can differ from the workspace's strict engine pin.
node_version=$(cat .node-version)
package_manager=$(node -p 'require("./package.json").packageManager')
export PATH="$PWD/.amp/tools/node_modules/.bin:$PATH"
if [[ $(node -v) != "v$node_version" || $(pnpm -v) != "${package_manager#pnpm@}" ]]; then
  npm install --prefix .amp/tools --no-audit --no-fund --no-save \
    "node@$node_version" "$package_manager"
fi
pnpm install --frozen-lockfile
pnpm --filter @tstack/sdk build
