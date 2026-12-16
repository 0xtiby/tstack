import { randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { createAuth, type AuthOptions } from "../src/features/auth/auth.ts";

// Generate from the production auth configuration without cloud bindings or I/O.
const auth = createAuth({
  database: new Proxy({} as AuthOptions["database"], {
    get() {
      throw new Error("Auth OpenAPI export must not access the database");
    },
  }),
  email: {
    async send() {
      throw new Error("Auth OpenAPI export must not send email");
    },
  },
  baseURL: "https://auth.example.invalid",
  secret: randomBytes(32).toString("hex"),
  emailFrom: "auth@example.invalid",
  trustedOrigins: [],
  cookiePrefix: "tstack-local",
});

export const authOpenapi =
  JSON.stringify(await auth.api.generateOpenAPISchema(), null, 2) + "\n";

if (import.meta.main) {
  await mkdir("generated", { recursive: true });
  await writeFile("generated/auth-openapi.json", authOpenapi);
}
