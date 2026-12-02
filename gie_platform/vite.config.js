import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import fs from 'fs'
import path from 'path'

// Fichiers de public/data conservés en production : configuration d'écran, pas des données.
const PRODUCTION_DATA_ALLOWLIST = new Set(['nouvelleFactureConfig.json'])

/** Retire les JSON de démo (public/data) du build, sauf si VITE_USE_MOCK_JSON=true. */
function stripMockDataFromBuild() {
  let dataDir = ''
  let keepMockData = false

  return {
    name: 'gie-strip-mock-data',
    apply: 'build',
    configResolved(config) {
      dataDir = path.resolve(config.root, config.build.outDir, 'data')
      keepMockData = config.env.VITE_USE_MOCK_JSON === 'true'
    },
    closeBundle() {
      if (keepMockData || !fs.existsSync(dataDir)) return
      for (const file of fs.readdirSync(dataDir)) {
        if (!PRODUCTION_DATA_ALLOWLIST.has(file)) {
          fs.rmSync(path.join(dataDir, file), { recursive: true, force: true })
        }
      }
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), stripMockDataFromBuild()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    // Même origine en local → plus de CORS / Failed to fetch vers :3001.
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:3002',
        changeOrigin: true,
      },
    },
  },
})
