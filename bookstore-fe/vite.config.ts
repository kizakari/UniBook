import { defineConfig, loadEnv } from 'vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import { nitro } from 'nitro/vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
export default defineConfig(({ mode, command }) => {
  const env = loadEnv(mode, '..', '')
  const target = env.API_INTERNAL_URL || 'http://127.0.0.1:4000'
  if (command === 'serve') process.env.API_INTERNAL_URL ??= target
  return {
    envDir: '..',
    server: {
      host: 'localhost',
      port: 3000,
      strictPort: true,
    },
    plugins: [
      tanstackStart(),
      nitro({
        preset: 'node-server',
        // API quản trị (/api/v1, theo API_Specification) được trình duyệt gọi cùng origin với FE;
        // server FE chuyển tiếp sang BE (dev và production), cookie phiên vì thế là first-party.
        routeRules: { '/api/v1/**': { proxy: target + '/api/v1/**' } },
      }),
      tailwind(),
      react(),
    ],
  }
})
