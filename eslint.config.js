import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'

// Al migrar un módulo, agrega aquí el nombre de su carpeta
const migratedModules = ['products', 'customer']

const restrictInternals = (modules) => ({
  'no-restricted-imports': [
    'error',
    {
      patterns: modules.map((name) => ({
        // Con alias o con ruta relativa: "@/features/x/…", "../x/…"
        regex: `^(@/features/|(\\.\\.?/)+(features/)?)${name}/`,
        message: `Importa desde @/features/${name}`,
      })),
    },
  ],
})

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
  // Un módulo migrado solo se importa desde su index.ts. En flat config, un segundo
  // `no-restricted-imports` sobre el mismo archivo reemplaza al primero en vez de sumarse:
  // por eso cada archivo recibe un solo bloque, armado desde `migratedModules`
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: migratedModules.map((name) => `src/features/${name}/**`),
    rules: restrictInternals(migratedModules),
  },
  // Dentro de un módulo migrado se restringen los demás, no el propio
  ...(migratedModules.length > 1 ? migratedModules : []).map((name) => ({
    files: [`src/features/${name}/**/*.{ts,tsx}`],
    rules: restrictInternals(migratedModules.filter((other) => other !== name)),
  })),
)
