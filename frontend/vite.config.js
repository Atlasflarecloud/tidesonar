import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  base: '/static/ui/',
  server: { host: '127.0.0.1', proxy: { '/api': 'http://127.0.0.1:8000' } },
  build: {
    outDir: '../src/tidesonar/static/ui',
    emptyOutDir: true,
    license: { fileName: 'licenses.txt' },
    rollupOptions: {
      output: {
        manualChunks: { react: ['react', 'react-dom/client'] },
        entryFileNames: 'workspace-[hash].js',
        chunkFileNames: '[name]-[hash].js',
        assetFileNames: '[name]-[hash][extname]',
      },
    },
  },
})
