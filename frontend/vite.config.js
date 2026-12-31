import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    open: true,
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          // Core React vendor bundle
          'react-vendor': ['react', 'react-dom', 'react-router-dom'],
          // Animation libraries
          'motion-vendor': ['framer-motion', 'gsap'],
          // Charts library
          'charts-vendor': ['recharts'],
          // Map library
          'map-vendor': ['leaflet', 'react-leaflet'],
          // Flow/graph library
          'flow-vendor': ['@xyflow/react'],
        },
      },
    },
  },
})
