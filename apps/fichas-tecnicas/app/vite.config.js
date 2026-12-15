import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Dos construcciones:
//   npm run build          -> dist/  (para el servidor: carga los datos con fetch, tiene service worker)
//   npm run build:archivo  -> dist-archivo/  (un solo index.html que se abre con doble clic, sin servidor)
// En la segunda todo va dentro del HTML (JS, CSS, fuentes y datos como data:), porque Chrome no deja
// cargar módulos ni hacer fetch de archivos locales desde file://.
export default defineConfig(({ mode }) => {
  const archivo = mode === 'archivo'
  return {
    base: './',
    plugins: [react()],
    server: { port: 5173 },
    build: archivo
      ? {
          outDir: 'dist-archivo',
          assetsInlineLimit: Number.MAX_SAFE_INTEGER,
          cssCodeSplit: false,
          modulePreload: false,
          rolldownOptions: {
            output: { format: 'iife', inlineDynamicImports: true },
            checks: { emptyImportMeta: false },
          },
        }
      : {},
  }
})
