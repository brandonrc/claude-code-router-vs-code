import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  plugins: [react()],

  // Build for WebView
  build: {
    outDir: 'dist/webview',
    emptyOutDir: true,

    // Output as single JS file for WebView
    rollupOptions: {
      input: path.resolve(__dirname, 'src/webview/index.tsx'),
      output: {
        entryFileNames: 'index.js',
        assetFileNames: 'index.[ext]',
        format: 'iife', // Immediately Invoked Function Expression for WebView
      },
    },

    // Inline assets for WebView compatibility
    assetsInlineLimit: 100000, // 100KB

    // Minify for production
    minify: 'terser',
    terserOptions: {
      compress: {
        drop_console: false, // Keep console for debugging
      },
    },

    // Source maps for debugging
    sourcemap: true,
  },

  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      '@core': path.resolve(__dirname, './src/core'),
      '@webview': path.resolve(__dirname, './src/webview'),
    },
  },

  // CSS configuration
  css: {
    postcss: {
      plugins: [
        require('tailwindcss'),
        require('autoprefixer'),
      ],
    },
  },

  // Define globals for WebView environment
  define: {
    'process.env.NODE_ENV': JSON.stringify(process.env.NODE_ENV || 'production'),
  },
});
