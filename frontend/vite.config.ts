import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const target = process.env.API_PROXY_TARGET || 'http://127.0.0.1:8000'
const proxy = { '/api': target, '/health': target }
export default defineConfig({
  server: { proxy },
  preview: { proxy },
  plugins: [react()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
})
