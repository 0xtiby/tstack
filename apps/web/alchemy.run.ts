import * as Cloudflare from "@alchemy.run/cloudflare";
import { Stack } from "alchemy";
import * as Effect from "effect/Effect";
import packageJson from "../../package.json" with { type: "json" };

const stackName = `${packageJson.name}-web`;

export const Website = Cloudflare.Website.Vite(
  "Website",
  Effect.gen(function* () {
    const { stage } = yield* Stack;
    return {
      name: `${stackName}-${stage}`,
      rootDir: import.meta.dirname,
    };
  }),
);

export type WebsiteEnv = Cloudflare.InferEnv<typeof Website>;

export default Stack(
  stackName,
  {
    providers: Cloudflare.providers(),
    state: Cloudflare.state(),
  },
  Effect.gen(function* () {
    const website = yield* Website;
    return { url: website.url };
  }),
);
