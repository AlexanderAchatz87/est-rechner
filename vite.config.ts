import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

// Alles landet in einer einzigen HTML-Datei, die ohne Server und ohne Internet läuft.
export default defineConfig({ plugins: [react(), viteSingleFile()], build: { chunkSizeWarningLimit: 5000 } })
