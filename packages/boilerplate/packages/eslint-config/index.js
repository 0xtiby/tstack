import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import rules from './architecture.js';

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/coverage/**',
      '**/storybook-static/**',
      '**/.expo/**',
      '**/.astro/**',
      '**/.output/**',
      '**/routeTree.gen.ts',
      '**/*.gen.ts',
      '**/generated/**',
    ],
  },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
  },
  {
    files: ['**/*.{ts,tsx,js,jsx,mjs,cjs,astro}'],
    plugins: { tstack: { rules } },
    rules: {
      'tstack/source-filename': 'error',
      'tstack/import-boundaries': 'error',
    },
  },
);
