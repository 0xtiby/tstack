import * as Cloudflare from "@alchemy.run/cloudflare";
import { WorkerEnvironment } from "alchemy/Workers/WorkerEnvironment";
import * as Effect from "effect/Effect";
import * as HttpServerRequest from "effect/http/HttpServerRequest";
import type { AuthOptions } from "../../src/features/auth/auth.ts";
import { Health } from "../../src/features/health/health.service.ts";
import { Server } from "../../src/server.ts";
import { installTestClock } from "./auth-otp-clock.ts";

export default Cloudflare.Worker(
  "Api",
  { main: import.meta.url },
  Effect.gen(function* () {
    const env = yield* WorkerEnvironment;
    const database = env.IDENTITY_DB as AuthOptions["database"];
    const email: AuthOptions["email"] = {
      async send(message) {
        if (!("text" in message)) throw new Error("Expected a text message");
        if (env.MAIL_FAIL === "true") throw new Error("Isolated mail failure");
        await database
          .prepare("INSERT INTO test_mail(address, body) VALUES (?, ?)")
          .bind(message.to, message.text)
          .run();
        return { messageId: "local-test" };
      },
    };
    const api = yield* Server.pipe(
      Effect.provide(Health.layer),
      Effect.provideService(WorkerEnvironment, { ...env, EMAIL: email }),
    );
    if (env.TEST_CLOCK !== "true") return api;
    const setTime = installTestClock();
    return {
      fetch: Effect.gen(function* () {
        const request = yield* HttpServerRequest.HttpServerRequest;
        setTime(request.headers["x-test-time"]);
        return yield* api.fetch;
      }),
    };
  }),
);
