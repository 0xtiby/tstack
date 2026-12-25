import * as Cloudflare from "@alchemy.run/cloudflare";
import * as Effect from "effect/Effect";
import * as HttpServerRequest from "effect/http/HttpServerRequest";
import * as HttpServerResponse from "effect/http/HttpServerResponse";
import { Auth, type Principal } from "../../src/features/auth/auth.service.ts";
import { Health } from "../../src/features/health/health.service.ts";
import { Mcp } from "../../src/mcp.service.ts";
import { Server } from "../../src/server.ts";

const notes = new Set<string>();
const privateNote = (user: Principal): Effect.Effect<string, string> =>
  user.email === "reader@example.com"
    ? Effect.succeed("note")
    : Effect.fail("Not the owner");
const result = (text: string, isError = false) => ({
  isError,
  content: [{ type: "text" as const, text }],
});
const tools = Mcp.layer([
  {
    name: "read_note",
    scope: "read",
    execute: (user) => Effect.succeed(result(user.email)),
  },
  {
    name: "write_note",
    scope: "write",
    execute: (user) =>
      Effect.sync(() => {
        notes.add(user.id);
        return result("saved");
      }),
  },
  {
    name: "delete_note",
    scope: "write",
    execute: (user) =>
      Effect.sync(() => result(notes.delete(user.id) ? "deleted" : "absent")),
  },
  {
    name: "private_note",
    scope: "read",
    execute: (user) =>
      privateNote(user).pipe(
        Effect.match({
          onSuccess: (text) => result(text),
          onFailure: (error) => result(error, true),
        }),
      ),
  },
]);

export default Cloudflare.Worker(
  "Api",
  { main: import.meta.url },
  Effect.gen(function* () {
    const server = yield* Server;
    const auth = yield* Auth;
    return {
      fetch: Effect.gen(function* () {
        const request = yield* HttpServerRequest.HttpServerRequest;
        if (request.url !== "/private-note") return yield* server.fetch;
        const principal = yield* auth
          .principal(new Headers(request.headers))
          .pipe(Effect.orDie);
        if (!principal) return HttpServerResponse.empty({ status: 401 });
        return yield* privateNote(principal).pipe(
          Effect.match({
            onSuccess: (text) => HttpServerResponse.text(text),
            onFailure: (error) =>
              HttpServerResponse.text(error, { status: 403 }),
          }),
        );
      }),
    };
  }).pipe(Effect.provide([Auth.layer, Health.layer, tools])),
);
