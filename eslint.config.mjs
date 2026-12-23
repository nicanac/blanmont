import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = [
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // No console statements in production
      'no-console': ['warn', { allow: ['warn', 'error'] }],
      
      // Enforce consistent naming conventions
      '@typescript-eslint/naming-convention': [
        'error',
        {
          selector: 'interface',
          format: ['PascalCase'],
          custom: {
            regex: '^I[A-Z]',
            match: false,
          },
        },
        {
          selector: 'typeAlias',
          format: ['PascalCase'],
        },
        {
          selector: 'variable',
          format: ['camelCase', 'PascalCase', 'UPPER_CASE'],
          leadingUnderscore: 'allow',
        },
        {
          selector: 'function',
          format: ['camelCase', 'PascalCase'],
        },
      ],
      
      // Require explicit return types for exported functions
      '@typescript-eslint/explicit-function-return-type': [
        'warn',
        {
          allowExpressions: true,
          allowTypedFunctionExpressions: true,
          allowHigherOrderFunctions: true,
        },
      ],
      
      // Prefer const assertions
      '@typescript-eslint/prefer-as-const': 'error',
      
      // Remove unused imports
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
        },
      ],
      
      // Enforce consistent function declarations
      'func-style': ['warn', 'declaration', { allowArrowFunctions: true }],
      
      // Prefer const over let
      'prefer-const': 'error',
      
      // Require JSDoc for exported functions
      'require-jsdoc': [
        'off', // Disabled as TypeScript provides type info
      ],
    },
  },
  {
    files: ["tests/**", "**/*.test.ts", "**/*.test.tsx"],
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
      'no-console': 'off',
      '@typescript-eslint/explicit-function-return-type': 'off',
      '@next/next/no-img-element': 'off',
    },
  },
  {
    // React Bits components (app/components/reactbits) are vendored close to upstream so they can be
    // diffed against reactbits.dev: their animation engines keep the latest-value ref pattern and
    // arrow helpers without return types. Our changes are listed in each file's header.
    files: ["app/components/reactbits/**"],
    rules: {
      'react-hooks/refs': 'off',
      'react-hooks/purity': 'off',
      '@typescript-eslint/explicit-function-return-type': 'off',
      '@next/next/no-img-element': 'off',
    },
  },
  {
    // Motion asset tooling (motion/<asset>/render-frames.mjs): Node build scripts that log
    // progress, like scripts/, but kept linted.
    files: ["motion/**"],
    rules: {
      'no-console': 'off',
      '@typescript-eslint/explicit-function-return-type': 'off',
    },
  },
  {
    ignores: [
      ".next/**",
      "out/**",
      "build/**",
      "next-env.d.ts",
      "debug-scripts/**",
      "docs/manuel/scripts/**",
      "scripts/**",
      ".*/**",
      ".claude/**",
      ".github/**",
      "graft/**",
      // Films rendered by scripts/year-film-video.ts (git-ignored).
      "video/**",
    ],
  },
];

export default eslintConfig;
