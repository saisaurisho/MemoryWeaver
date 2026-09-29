import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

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
        '**/Documents/**',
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
