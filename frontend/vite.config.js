import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const projectPath = fileURLToPath(new URL('.', import.meta.url));

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss()
  ],
  server: {
    port: 5173,
    fs: {
      // Vite refuses to serve any path containing ":", so the check must be off in
      // such a folder. Any file on the computer is then readable through the dev
      // server, so do not combine that with --host.
      strict: !projectPath.includes(':')
    }
  }
})
