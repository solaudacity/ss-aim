import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// GitHub Pages公開時のbase設定
// リポジトリ名: ss-aim
export default defineConfig({
  plugins: [react()],
  base: '/ss-aim/',
  server: {
    port: 5173,
  },
})
