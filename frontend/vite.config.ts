
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],

  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: true,

    // Development only: allow the app to be opened through a new LAN IP,
    // hostname, or temporary tunnel without editing this file after a network change.
    allowedHosts: true,

    proxy: {
      '/backend': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
        rewrite: (path) =>
          path.replace(/^\/backend(?=\/|$)/, ''),
      },
    },
  },

  preview: {
    host: '0.0.0.0',
    port: 4173,
    strictPort: true,
    proxy: {
      '/backend': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
        rewrite: (path) =>
          path.replace(/^\/backend(?=\/|$)/, ''),
      },
    },
  },
})
