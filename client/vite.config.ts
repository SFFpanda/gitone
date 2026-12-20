import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  // Relative asset URLs, so a build works under any path, not just the
  // origin root. The hosted preview serves the app from a sub-path.
  base: './',
  plugins: [react()],
})
