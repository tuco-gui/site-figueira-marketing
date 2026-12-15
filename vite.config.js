import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  // Segunda entrada: admin padrao do blog (/admin), igual ao da Consult.
  build: { rollupOptions: { input: { index: 'index.html', admin: 'admin.html' } } },
  resolve: {
    alias: {
      '@': '/src',
    },
  },
})
