import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// /api/* is forwarded to the FastAPI dev server, so the browser sees one origin.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:8000',
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
})
