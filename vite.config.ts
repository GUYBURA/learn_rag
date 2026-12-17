import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

const fromRoot = (path: string) => fileURLToPath(new URL(path, import.meta.url))

// The app's entry HTML lives in web/. The earlier standalone guide is archived in archive/old-guide.html.
export default defineConfig({
  root: fromRoot('./web'),
  publicDir: false,
  // JSX goes through src/thai/jsx-runtime.ts, which keeps Thai words whole when a line wraps.
  plugins: [react({ jsxImportSource: '#thai' }), tailwindcss()],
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
