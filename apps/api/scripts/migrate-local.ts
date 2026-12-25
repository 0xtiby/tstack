import {
  ALCHEMY_DEFAULT_TABLE,
  applyMigrations,
} from "@alchemy.run/sql/Migrations";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as Effect from "effect/Effect";
import type { Miniflare } from "miniflare";

// Standalone Miniflare runs outside the Alchemy stack. Use the same migration ledger.
export async function migrateLocal(worker: Miniflare, dir = "./migrations") {
  const db = await worker.getD1Database("DB");
  await Effect.runPromise(
    applyMigrations({
      resolved: { dir, table: ALCHEMY_DEFAULT_TABLE },
      executor: {
        dialect: "sqlite",
        query: (sql, params = []) =>
          Effect.promise(async () => {
            const statement = db.prepare(sql).bind(...params);
            return (await statement.all()).results;
          }),
        batch: (statements) =>
          Effect.promise(async () => {
            await db.batch(statements.map((sql) => db.prepare(sql)));
          }),
      },
    }).pipe(Effect.provide(NodeServices.layer)),
  );
  return db;
}
