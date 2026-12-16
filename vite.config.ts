import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

const fromRoot = (path: string) => fileURLToPath(new URL(path, import.meta.url))

// The repo root keeps the original standalone guide at index.html, so the app's entry HTML lives in web/.
export default defineConfig({
  root: fromRoot('./web'),
  publicDir: false,
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: [{ find: /^\/src\//, replacement: `${fromRoot('./src')}/` }],
  },
  server: { fs: { allow: [fromRoot('.')] } },
  build: { outDir: fromRoot('./dist'), emptyOutDir: true },
  test: {
    root: fromRoot('.'),
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
})
