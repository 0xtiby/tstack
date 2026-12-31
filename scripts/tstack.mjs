#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import {
  lstatSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";

const [command, slug, ...extra] = process.argv.slice(2);
if (
  command !== "init" ||
  !slug ||
  extra.length ||
  !/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(slug) ||
  slug.includes("tstack") ||
  slug.length > 35
) {
  console.error(
    "Usage: tstack init my-project (lowercase kebab-case, up to 35 characters, excluding tstack)",
  );
  process.exit(1);
}

const root = resolve(import.meta.dirname, "..");
const target = resolve(slug);
const displayName = slug
  .split("-")
  .map((word) => word[0].toUpperCase() + word.slice(1))
  .join(" ");
const prefix = slug.toUpperCase().replaceAll("-", "_");
// Only export versioned product files. Never copy local credentials or build output.
const files = execFileSync(
  "git",
  [
    "ls-files",
    "-z",
    "--",
    "apps/api",
    "apps/app",
    "apps/cli",
    "apps/consumer-frontend",
    "packages/emails",
    "packages/sdk",
    "docs/adr",
    "docs/coding-standards.md",
    "docs/amp.md",
    ".amp/services.yaml",
    "scripts/check-sdk.mjs",
    "scripts/mailbox.ts",
    "scripts/orb-setup.sh",
    ".gitignore",
    ".node-version",
    ".npmrc",
    ".prettierignore",
    "eslint.config.mjs",
    "prettier.config.mjs",
    "package.json",
    "pnpm-lock.yaml",
    "pnpm-workspace.yaml",
    "tsconfig.base.json",
    "turbo.json",
  ],
  { cwd: root, encoding: "utf8" },
)
  .split("\0")
  .filter(Boolean);

mkdirSync(target);
try {
  for (const path of files) {
    const source = join(root, path);
    const stat = lstatSync(source);
    if (!stat.isFile()) throw new Error(`Expected regular file: ${path}`);
    const destination = join(target, path.replaceAll("tstack", slug));
    mkdirSync(dirname(destination), { recursive: true });
    let data = readFileSync(source);
    if (!data.includes(0)) {
      let text = data.toString();
      if (path === "package.json") {
        const manifest = JSON.parse(text);
        delete manifest.bin;
        delete manifest.scripts["check:init"];
        text = JSON.stringify(manifest, null, 2) + "\n";
      }
      if (path === "pnpm-lock.yaml")
        text = text.replace(
          /^ {2}(apps\/tstack-commercial|packages\/harness):[\s\S]*?\n\n/gm,
          "",
        );
      if (path === "eslint.config.mjs")
        text = text.replace(/^ +"apps\/tstack-commercial\/.*\n/gm, "");
      if (path === "docs/coding-standards.md")
        text = text.replace(/^.*\(engineering\/index.md\).*\n/gm, "");
      data = text
        .replaceAll("TSTACK", prefix)
        .replaceAll("TStack", displayName)
        .replaceAll("tstack", slug);
    }
    writeFileSync(destination, data, { mode: stat.mode });
  }
  writeFileSync(
    join(target, "README.md"),
    `# ${displayName}

## Setup

Use Node.js from .node-version and the pnpm version in package.json. Run \`pnpm install --frozen-lockfile\`.

Edit only \`displayName\` in package.json to rebrand, then rebuild and commit the rendered emails. Keep \`name\` and \`scheme\` stable for infrastructure and native sign-in.

See the [API](apps/api/README.md), [app](apps/app/README.md), [CLI](apps/cli/README.md), [SDK](packages/sdk/README.md) and [website](apps/consumer-frontend/README.md). [Amp setup](docs/amp.md) is optional.

## Quality policy

\`\`\`sh
pnpm build
pnpm lint
pnpm typecheck
pnpm test
\`\`\`
`,
  );
} catch (error) {
  rmSync(target, { recursive: true, force: true });
  throw error;
}
