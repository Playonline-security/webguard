import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ command, isPreview, mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const fallback =
    command === 'build' || isPreview ? '/webguard/prototype/' : '/'
  return {
    base: env.VITE_BASE_PATH || fallback,
    plugins: [react()],
    server: {
      host: true,
      port: 5173,
    },
  }
})
