import { defineConfig } from 'vite'

export default defineConfig({
  build: {
    lib: {
      entry: "src/index.ts",
      fileName: 'minesweeper',
      cssFileName: "minesweeper",
      formats: ["es"],
    },
    outDir: "dist-lib",
    copyPublicDir: false,
  },
})
