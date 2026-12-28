import { defineConfig } from 'vitest/config'
import path from 'path'
import tailwindcss from '@tailwindcss/vite'


export default defineConfig({
  plugins: [
    tailwindcss()
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  base: "/",
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.{ts,tsx}"],
    setupFiles: "./src/test/setup.ts",
    env: { VITE_API_URL_PROD: "http://api.test" },
    testTimeout: 15000,
    // Node 25+ trae un localStorage propio que tapa el de jsdom
    poolOptions: { forks: { execArgv: ["--no-experimental-webstorage"] } },
  },
})
