import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'

// Normally the dev server talks to the local Python server with no sign-in. aws/signin_test.sh
// sets these to try the hosted sign-in and data API from this computer.
const api = process.env.API_TARGET ?? 'http://127.0.0.1:8765'
const auth = process.env.AUTH_CLIENT
  ? { region: process.env.AUTH_REGION ?? 'eu-north-1', clientId: process.env.AUTH_CLIENT }
  : null
const configJson: Plugin = {
  name: 'config-json',
  configureServer(server) {
    server.middlewares.use('/config.json', (_req, res) => {
      res.setHeader('content-type', 'application/json')
      res.end(JSON.stringify({ auth, hands: !auth }))
    })
  },
}

export default defineConfig({
  plugins: [react(), tailwindcss(), configJson],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server: { port: 5173, proxy: { '/api': { target: api, changeOrigin: true } } },
  test: { environment: 'node' },
})
