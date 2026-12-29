import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'

export default tseslint.config(
  { ignores: ['dist', 'public/mockServiceWorker.js'] },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      ecmaVersion: 2025,
      globals: globals.browser,
    },
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': [
        'warn',
        { allowConstantExport: true },
      ],
      "@typescript-eslint/no-explicit-any": ["warn", { ignoreRestArgs: true }],
    },
  },
  // Un módulo migrado solo se importa desde su index.ts. Cada módulo que se migre se agrega aquí
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/features/products/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              // Con alias o con ruta relativa: "@/features/products/…", "../products/…"
              regex: '^(@/features/|(\\.\\.?/)+(features/)?)products/',
              message: 'Importa desde @/features/products',
            },
          ],
        },
      ],
    },
  },
)
