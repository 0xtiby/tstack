import * as Cloudflare from "@alchemy.run/cloudflare";
import { Stack } from "alchemy";
import * as Effect from "effect/Effect";
import packageJson from "../../package.json" with { type: "json" };

const stackName = `${packageJson.name}-app`;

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
      command: "pnpm export:web",
      outdir: "dist/web",
      env: {
        EXPO_PUBLIC_API_URL: process.env.EXPO_PUBLIC_API_URL ?? "",
        EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID:
          process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ?? "",
        EXPO_PUBLIC_APPLE_BROWSER_ENABLED:
          process.env.EXPO_PUBLIC_APPLE_BROWSER_ENABLED ?? "false",
      },
      assets: { notFoundHandling: "single-page-application" },
    });
    return { url: site.url };
  }),
);
