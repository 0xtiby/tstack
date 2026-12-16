import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "sqlite",
  schema: "./src/features/auth/auth.schema.ts",
  out: "./drizzle",
});
