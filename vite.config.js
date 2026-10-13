import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],

  server: {
    watch: {
      ignored: [
        '**/.venv/**',
        '**/AI/**',
        '**/server/**',
        '**/dist/**',
        '**/memory.db/**',
        path.resolve(__dirname, 'Documents') + '/**',
        '**/.git/**',
      ],
    },
    proxy: {
      "/api": {
        target: "http://localhost:5000",
        changeOrigin: true,
      },
    },
  },
})
