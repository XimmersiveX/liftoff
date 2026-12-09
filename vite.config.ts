import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// /api goes to the vote server (server/), as Caddy does in production.
export default defineConfig({
  plugins: [react()],
  server: { proxy: { '/api': 'http://127.0.0.1:8787' } },
})
