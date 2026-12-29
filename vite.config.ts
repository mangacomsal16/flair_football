import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  resolve: { dedupe: ['react', 'react-dom', 'three'] },
  // Pré-empacota tudo de uma vez: evita recarregar no meio da primeira abertura
  optimizeDeps: { include: ['react', 'react-dom/client', 'three', '@react-three/fiber', 'zustand', 'zustand/middleware'] },
  // Caminhos relativos: a pasta dist funciona em qualquer servidor estático.
  base: './',
  server: { port: 5173, strictPort: false },
  build: { target: 'es2022', chunkSizeWarningLimit: 1800 },
});
