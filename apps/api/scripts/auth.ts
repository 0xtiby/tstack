import { drizzleAdapter } from "@better-auth/drizzle-adapter/relations-v2";
import { betterAuth } from "better-auth/minimal";
import { authOptions } from "../src/features/auth/auth.options.ts";

// The generator needs the adapter dialect, never a live D1 connection.
export const auth = betterAuth({
  baseURL: "http://localhost",
  database: drizzleAdapter({}, { provider: "sqlite" }),
  ...authOptions(async () => {
    throw new Error("Schema generation cannot send email");
  }),
});
