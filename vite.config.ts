import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig(({ command, mode }) => {
  // Without a URL viem silently falls back to the slow public RPC; without an address nothing can be anchored.
  if (command === 'build') {
    const env = loadEnv(mode, process.cwd())
    for (const name of ['VITE_ALCHEMY_URL', 'VITE_CONTRACT_ADDRESS']) {
      if (!env[name]) throw new Error(`${name} is empty. Copy .env.example to .env.local and fill it in.`)
    }
  }

  return {
    plugins: [
      react(),
      VitePWA({
        registerType: 'autoUpdate',
        manifest: {
          name: 'Health Cheq',
          short_name: 'Health Cheq',
          description: 'Health records that survive no signal, and show any change.',
          theme_color: '#F2F2F7',
          background_color: '#F2F2F7',
          display: 'standalone',
          orientation: 'portrait',
          icons: [
            { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          ],
        },
      }),
    ],
  }
})
