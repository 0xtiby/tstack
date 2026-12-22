import * as Cloudflare from "@alchemy.run/cloudflare";
import { Stack } from "alchemy";
import * as Effect from "effect/Effect";
import packageJson from "../../package.json" with { type: "json" };

const stackName = `${packageJson.name}-consumer-frontend`;

export default Stack(
  stackName,
  {
    providers: Cloudflare.providers(),
    state: Cloudflare.state(),
  },
  Effect.gen(function* () {
    const { stage } = yield* Stack;
    const site = yield* Cloudflare.Website.StaticSite("Site", {
      name: `${stackName}-${stage}`,
      cwd: import.meta.dirname,
      command: "pnpm build",
      outdir: "dist",
      env: { SITE_URL: process.env.SITE_URL ?? "" },
      assets: {
        htmlHandling: "force-trailing-slash",
        notFoundHandling: "none",
      },
    });
    return { url: site.url };
  }),
);
