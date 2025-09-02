import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
  port: 5174,
    proxy: {
      '/api/v1': {
    target: 'http://localhost:8000',
        changeOrigin: true,
        // If backend doesn't expect the /api/v1 prefix internally (already included), leave rewrite commented out.
        // rewrite: path => path
      }
    }
  }
})
