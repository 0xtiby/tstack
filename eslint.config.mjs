import js from "@eslint/js";
import { defineConfig, globalIgnores } from "eslint/config";
import globals from "globals";
import tseslint from "typescript-eslint";
import astro from "eslint-plugin-astro";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import tanstackRouter from "@tanstack/eslint-plugin-router";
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
    "apps/mobile/.expo/**",
    "apps/mobile/ios/**",
    "apps/mobile/android/**",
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
    files: ["apps/{web,mobile}/**/*.{ts,tsx}"],
    extends: [reactHooks.configs.flat.recommended],
  },
  {
    files: ["apps/web/**/*.{ts,tsx}"],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    extends: [
      tanstackRouter.configs["flat/recommended"],
      tanstackQuery.configs["flat/recommended"],
    ],
  },
  {
    files: ["apps/web/src/**/*.{ts,tsx}"],
    languageOptions: { globals: globals.browser },
  },
  {
    files: ["apps/web/src/**/*.tsx"],
    // TanStack transforms route exports; this rule rejects valid local route components.
    ignores: ["apps/web/src/routes/**"],
    extends: [reactRefresh.configs.vite],
  },
]);
