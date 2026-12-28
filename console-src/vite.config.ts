import path from "node:path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"
import { viteSingleFile } from "vite-plugin-singlefile"

export default defineConfig({
  plugins: [react(), tailwindcss(), viteSingleFile()],
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  // One self-contained file, committed, so users never need Node.
  build: { outDir: "../console", emptyOutDir: false, modulePreload: false },
  server: { proxy: { "/api": "http://127.0.0.1:4747", "/assets": "http://127.0.0.1:4747" } },
})
