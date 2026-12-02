import base44 from "@base44/vite-plugin"
import react from '@vitejs/plugin-react'
import path from 'path'
import { fileURLToPath } from 'url'
import { defineConfig, loadEnv } from 'vite'
import { yandexWebmasterPlugin } from './scripts/yandex-webmaster.mjs'

const projectDir = path.dirname(fileURLToPath(import.meta.url))

// https://vite.dev/config/
export default defineConfig(async ({ mode, command }) => {
  const screenshots = command === 'serve' && mode === 'screenshots';
  const yandex = command === 'build' && mode === 'production' ? loadEnv(mode, projectDir, 'VITE_YANDEX_') : {};
  return {
  ...(screenshots ? {
    define: { 'import.meta.env.VITE_API_URL': JSON.stringify('') },
    server: { host: '127.0.0.1' },
  } : {}),
  resolve: {
    alias: {
      '@': path.resolve(projectDir, './src'),
    },
  },
  plugins: [
    ...(yandex.VITE_YANDEX_WEBMASTER_VERIFICATION ? [yandexWebmasterPlugin(yandex.VITE_YANDEX_WEBMASTER_VERIFICATION)] : []),
    ...(screenshots ? [(await import('./scripts/screenshot-demo.mjs')).screenshotDemoPlugin()] : []),
    ...(mode === 'development' ? [
      base44({
        legacySDKImports: process.env.BASE44_LEGACY_SDK_IMPORTS === 'true',
        hmrNotifier: true,
        navigationNotifier: true,
        analyticsTracker: true,
        visualEditAgent: true,
      }),
    ] : []),
    react(),
  ]
  };
});
