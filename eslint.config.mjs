import js from "@eslint/js";
import { defineConfig, globalIgnores } from "eslint/config";
import globals from "globals";
import tseslint from "typescript-eslint";
import astro from "eslint-plugin-astro";
import reactHooks from "eslint-plugin-react-hooks";
import tanstackQuery from "@tanstack/eslint-plugin-query";

export default defineConfig([
  globalIgnores([
    "**/dist/**",
    "**/.astro/**",
    "**/.nimbus/**",
    "**/.alchemy/**",
    "**/.wrangler/**",
    "**/.turbo/**",
    "**/coverage/**",
    ".amp/**",
    "**/generated/**",
    "apps/app/.expo/**",
    "apps/app/ios/**",
    "apps/app/android/**",
  ]),
  js.configs.recommended,
  tseslint.configs.recommended,
  astro.configs.recommended,
  {
    files: ["**/*.{js,mjs,cjs,ts,astro}"],
    languageOptions: { globals: globals.node },
  },
  {
    files: ["**/*.{js,mjs,cjs,ts,tsx,astro}"],
    rules: {
      complexity: ["warn", 10],
      "@typescript-eslint/no-explicit-any": "warn",
    },
  },
  {
    files: [
      "apps/consumer-frontend/**/*.astro",
      "apps/tstack-commercial/**/*.astro",
    ],
    languageOptions: {
      parserOptions: { parser: tseslint.parser },
    },
  },
  {
    files: [
      "apps/consumer-frontend/**/*.astro/*.{js,ts}",
      "apps/tstack-commercial/**/*.astro/*.{js,ts}",
    ],
    languageOptions: { globals: globals.browser },
  },
  {
    files: ["apps/app/**/*.{ts,tsx}"],
    extends: [
      reactHooks.configs.flat.recommended,
      tanstackQuery.configs["flat/recommended"],
    ],
  },
]);
