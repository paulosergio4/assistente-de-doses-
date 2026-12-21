import { defineConfig } from 'vite'
export default defineConfig({
  root: 'web',
  base: process.env.VITE_BASE ?? './',
  build: { outDir: '../dist', emptyOutDir: true },
})
