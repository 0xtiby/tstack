import * as Cloudflare from "@alchemy.run/cloudflare";
import { WorkerEnvironment } from "alchemy/Workers/WorkerEnvironment";
import * as Effect from "effect/Effect";
import * as HttpServerRequest from "effect/http/HttpServerRequest";
import type { D1PreparedStatement } from "@cloudflare/workers-types";
import { createAuth, type AuthOptions } from "../../src/features/auth/auth.ts";
import { Health } from "../../src/features/health/health.service.ts";
import { Server } from "../../src/server.ts";
import { installTestClock } from "./auth-otp-clock.ts";

export default Cloudflare.Worker(
  "Api",
  { main: import.meta.url },
  Effect.gen(function* () {
    const env = yield* WorkerEnvironment;
    const binding = env.IDENTITY_DB as AuthOptions["database"];
    // The test transport removes membership after BA's permission pre-read and
    // before executing the real D1 UPDATE. No production hooks or fake database.
    function revokeBeforeWrite(
      statement: D1PreparedStatement,
    ): D1PreparedStatement {
      return new Proxy(statement, {
        get(target, key) {
          const method = Reflect.get(target, key, target);
          if (typeof method !== "function") return method;
          if (key === "bind")
            return (...args: unknown[]) =>
              revokeBeforeWrite(Reflect.apply(method, target, args));
          return async (...args: unknown[]) => {
            await binding
              .prepare(
                "DELETE FROM member WHERE id IN (SELECT member_id FROM test_organization_revoke)",
              )
              .run();
            return Reflect.apply(method, target, args);
          };
        },
      });
    }
    const database = new Proxy(binding, {
      get(target, key) {
        if (key === "prepare")
          return (query: string) => {
            const statement = target.prepare(query);
            return env.ORGANIZATION_WRITE_RACE === "true" &&
              /UPDATE\s+"?organization"?\s+SET\s+"?name"?/i.test(query)
              ? revokeBeforeWrite(statement)
              : statement;
          };
        const value = Reflect.get(target, key, target);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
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
    const server = yield* Server.pipe(
      Effect.provide(Health.layer),
      Effect.provideService(WorkerEnvironment, {
        ...env,
        IDENTITY_DB: database,
        EMAIL: email,
      }),
    );
    if (env.ORGANIZATION_CONTEXT_PROBE !== "true" && env.TEST_CLOCK !== "true")
      return server;
    const setTime = env.TEST_CLOCK === "true" ? installTestClock() : undefined;
    const auth = createAuth({
      database,
      email,
      baseURL: "http://api",
      secret: env.BETTER_AUTH_SECRET as string,
      emailFrom: "auth@example.invalid",
      cookiePrefix: "tstack-local",
      trustedOrigins: [],
    });
    return {
      ...server,
      fetch: Effect.gen(function* () {
        const request = yield* HttpServerRequest.HttpServerRequest;
        setTime?.(request.headers["x-test-time"]);
        const response = yield* server.fetch;
        if (env.ORGANIZATION_CONTEXT_PROBE !== "true") return response;
        // A second adapter using the same module-scoped ALS runs after dispatch.
        // Without restoration it would reuse the previous request's organization.
        yield* Effect.promise(async () => {
          const { adapter } = await auth.$context;
          try {
            await adapter.create({
              model: "organization",
              data: {
                name: "Escaped",
                slug: crypto.randomUUID(),
                createdAt: new Date(),
              },
            });
            throw new Error("Organization dispatch context escaped");
          } catch (error) {
            const cause =
              error instanceof Error ? (error.cause ?? error) : error;
            if (!String(cause).includes("organization_requires_owner"))
              throw error;
          }
          const updated = await adapter.update({
            model: "organization",
            where: [{ field: "id", value: "missing-probe-organization" }],
            update: { name: "Escaped" },
          });
          if (updated)
            throw new Error("Organization update dispatch context escaped");
          await binding
            .prepare("INSERT INTO test_organization_context_probe VALUES (1)")
            .run();
        });
        return response;
      }),
    };
  }),
);
