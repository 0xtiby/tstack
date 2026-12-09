import * as Cloudflare from "@alchemy.run/cloudflare";
import { Stack } from "alchemy";
import { AlchemyContext } from "alchemy/AlchemyContext";
import { localState } from "alchemy/State/LocalState";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import packageJson from "../../package.json" with { type: "json" };
import Worker from "./src/worker.ts";

const stackName = `${packageJson.name}-api`;

export default Stack(
  stackName,
  {
    providers: Cloudflare.providers(),
    state: Layer.unwrap(
      Effect.map(AlchemyContext, ({ dev }) =>
        dev ? localState() : Cloudflare.state(),
      ),
    ),
  },
  Effect.gen(function* () {
    const worker = yield* Worker;
    return { url: worker.url };
  }),
);
