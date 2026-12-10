import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    host: '127.0.0.1',
    hmr: process.env.VITE_HMR === '1' ? true : false,
  },
  build: {
    chunkSizeWarningLimit: 1800,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return;
          if (id.includes('/prismjs/')) return 'vendor-prismjs';
          if (id.includes('react-syntax-highlighter') || id.includes('/refractor/')) {
            return 'vendor-syntax';
          }
          if (
            id.includes('/react-markdown/') ||
            id.includes('/remark-gfm/') ||
            id.includes('/remark-parse/') ||
            id.includes('/remark-rehype/') ||
            id.includes('/remark-math/') ||
            id.includes('/rehype-katex/') ||
            id.includes('/unified/') ||
            id.includes('/micromark') ||
            id.includes('/mdast') ||
            id.includes('/hast') ||
            id.includes('/vfile') ||
            id.includes('/unist')
          ) {
            return 'vendor-markdown';
          }
          if (id.includes('/katex/')) return 'vendor-katex';
          if (id.includes('/three/')) return 'vendor-three';
          if (id.includes('/lucide-react/')) return 'vendor-icons';
          if (id.includes('/@monaco-editor/') || id.includes('/monaco-editor/')) {
            return 'vendor-monaco';
          }
          if (
            id.includes('/node_modules/react-dom/') ||
            id.includes('/node_modules/react/') ||
            id.includes('/node_modules/scheduler/')
          ) {
            return 'vendor-react';
          }
        },
      },
    },
  },
});
