/**
 * @aegis/config — shared config exports for the monorepo.
 *
 * Per master spec §5:
 *   "packages/config/ — shared eslint / tsconfig / tailwind configs"
 */

export const baseTsConfig = {
  compilerOptions: {
    target: 'ES2022',
    lib: ['ES2022'],
    strict: true,
    noImplicitOverride: true,
    noFallthroughCasesInSwitch: true,
    noUncheckedIndexedAccess: true,
    esModuleInterop: true,
    skipLibCheck: true,
    forceConsistentCasingInFileNames: true,
    resolveJsonModule: true,
    isolatedModules: true,
  },
};

export const sharedEslintRules = {
  '@typescript-eslint/no-explicit-any': 'off',
  '@typescript-eslint/no-unused-vars': ['warn', { argsIgnorePattern: '^_' }],
  'no-console': ['warn', { allow: ['warn', 'error'] }],
  'prefer-const': 'error',
};

export const sharedTailwindConfig = {
  content: [
    './src/**/*.{ts,tsx}',
    './apps/*/src/**/*.{ts,tsx}',
    './packages/*/src/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      borderRadius: {
        xl: '20px',
        '2xl': '24px',
        '3xl': '28px',
      },
    },
  },
};
