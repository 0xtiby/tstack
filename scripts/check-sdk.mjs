import { execFileSync } from "node:child_process";

const changes = execFileSync(
  "git",
  [
    "status",
    "--porcelain",
    "--untracked-files=all",
    "--",
    "apps/api/generated",
    "packages/sdk/src/generated",
  ],
  { encoding: "utf8" },
);

if (changes) {
  console.error(
    "Generated API/SDK files are out of date. Run pnpm sdk:generate and commit the results.\n" +
      changes,
  );
  process.exitCode = 1;
}
