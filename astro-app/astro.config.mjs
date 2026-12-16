import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('./', import.meta.url));
const packages = fileURLToPath(new URL('../node_modules/', import.meta.url));
const sharedTypes = fileURLToPath(new URL('../packages/core-schema-and-agent-bridge/types.ts', import.meta.url));
const api = process.env.EMBER_DEV_API;
export default defineConfig({
  output: 'static',
  integrations: [react()],
  server: { host: '127.0.0.1', port: Number(process.env.EMBER_DEV_PORT || 4321) },
  vite: {
    build: { assetsInlineLimit: 0 },
    server: {
      strictPort: true,
      fs: { allow: [root, packages, sharedTypes], deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.ember/**', '**/.ember-preview/**'] },
      ...(api ? { proxy: { '/api/workspace': { target: api, changeOrigin: true } } } : {}),
    },
  },
});
