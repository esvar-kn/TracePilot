import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        // Split large, rarely changing libraries so app updates don't invalidate them.
        manualChunks(id) {
          if (!id.includes('node_modules')) return
          if (/[\\/]node_modules[\\/](recharts|d3-|victory-vendor|@reduxjs|immer|reselect|redux|es-toolkit|decimal\.js-light|eventemitter3)/.test(id)) return 'charts'
          if (/[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/.test(id)) return 'react'
        }
      }
    }
  },
  server: {
    fs: { allow: ['.', '../server/src/cleanUsage.js', '../server/src/metrics.js', '../server/src/insights.js'] },
    proxy: { '/api': 'http://127.0.0.1:3000' }
  }
})
