import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { fileURLToPath } from 'node:url'

const fromRoot = (p) => fileURLToPath(new URL(p, import.meta.url))

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      // The impact engine and dataset live at the repo root and are shared with the backend.
      '@engine': fromRoot('../engine'),
      '@data': fromRoot('../data'),
    },
  },
  server: {
    fs: { allow: ['..'] },
    // When the backend runs (cd backend && npm start), sign-in uses its real, server-side auth.
    proxy: { '/api': { target: process.env.API_URL ?? 'http://localhost:4000', changeOrigin: true } },
  },
})
