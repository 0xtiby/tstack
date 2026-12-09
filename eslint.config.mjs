import js from "@eslint/js";
import { defineConfig, globalIgnores } from "eslint/config";
import globals from "globals";
import tseslint from "typescript-eslint";
import astro from "eslint-plugin-astro";

export default defineConfig([
  globalIgnores([
    "**/dist/**",
    "**/.astro/**",
    "**/.nimbus/**",
    "**/.alchemy/**",
    "**/.turbo/**",
    "**/coverage/**",
    ".amp/**",
    "**/generated/**",
  ]),
  js.configs.recommended,
  tseslint.configs.recommended,
  astro.configs.recommended,
  {
    files: ["**/*.{js,mjs,cjs,ts,astro}"],
    languageOptions: { globals: globals.node },
    rules: {
      complexity: ["warn", 10],
      "@typescript-eslint/no-explicit-any": "warn",
    },
  },
  {
    files: ["apps/consumer-frontend/**/*.astro"],
    languageOptions: {
      parserOptions: { parser: tseslint.parser },
    },
  },
  {
    files: ["apps/consumer-frontend/**/*.astro/*.{js,ts}"],
    languageOptions: { globals: globals.browser },
  },
]);
