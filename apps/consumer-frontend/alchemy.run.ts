import * as Cloudflare from "@alchemy.run/cloudflare";
import { Stack } from "alchemy";
import { AlchemyContext } from "alchemy/AlchemyContext";
import { Stage } from "alchemy/Stage";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

export default Stack(
  "tstack-consumer-frontend",
  {
    providers: Cloudflare.providers(),
    // Validate before building the remote state layer: even plan can bootstrap it.
    state: Layer.unwrap(
      Effect.gen(function* () {
        const stage = yield* Stage;
        const { dev } = yield* AlchemyContext;
        if (dev) {
          return yield* Effect.die(
            new Error(
              "Use pnpm dev for local Astro development, not alchemy dev.",
            ),
          );
        }
        if (stage !== "staging" && stage !== "production") {
          return yield* Effect.die(
            new Error(
              "Select --stage staging or --stage production explicitly.",
            ),
          );
        }
        if (process.env.ALCHEMY_STATE_BACKEND !== "cloudflare") {
          return yield* Effect.die(
            new Error(
              "Cloud activation is deferred to BIT-17. Select and authorize the remote state backend there before setting ALCHEMY_STATE_BACKEND=cloudflare. Even plan may create or update cloud resources.",
            ),
          );
        }
        const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
        if (!accountId || !/^[a-f0-9]{32}$/.test(accountId)) {
          return yield* Effect.die(
            new Error(
              "Set an explicit CLOUDFLARE_ACCOUNT_ID (32 lowercase hex characters).",
            ),
          );
        }
        if (!process.env.CLOUDFLARE_API_TOKEN) {
          return yield* Effect.die(
            new Error(
              "Provide CLOUDFLARE_API_TOKEN through approved secret storage; no profile fallback is used.",
            ),
          );
        }
        const siteUrl = new URL(
          process.env.SITE_URL || "http://localhost:4321",
        );
        if (
          siteUrl.protocol !== "https:" ||
          siteUrl.hostname === "example.com" ||
          siteUrl.hostname === "localhost" ||
          siteUrl.username ||
          siteUrl.password
        ) {
          return yield* Effect.die(
            new Error(
              "Set SITE_URL to this app/stage's real public HTTPS URL before cloud execution.",
            ),
          );
        }
        return Cloudflare.state({ accountId });
      }),
    ),
  },
  Effect.gen(function* () {
    const { stage } = yield* Stack;
    const site = yield* Cloudflare.Website.StaticSite("Site", {
      name: `tstack-consumer-frontend-${stage}`,
      cwd: import.meta.dirname,
      command: "pnpm build",
      outdir: "dist",
      env: { SITE_URL: process.env.SITE_URL! },
      assets: {
        htmlHandling: "force-trailing-slash",
        notFoundHandling: "none",
      },
    });
    return { url: site.url };
  }),
);
