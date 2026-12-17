import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    fs: { allow: ['.', '../server/src/cleanUsage.js', '../server/src/metrics.js', '../server/src/insights.js'] },
    proxy: { '/api': 'http://127.0.0.1:3000' }
  }
})
