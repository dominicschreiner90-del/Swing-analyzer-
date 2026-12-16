import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // Relative Pfade, damit die Seite auch unter github.io/<repo>/ läuft.
  base: './',
})
