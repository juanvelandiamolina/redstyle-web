// @ts-check
import { defineConfig } from 'astro/config';
import ensayo from './scripts/ensayo-vite.mjs';

// Mientras no haya dominio propio, la web vivirá en el subdominio gratuito de Cloudflare Pages.
export default defineConfig({
  site: 'https://redstyle.pages.dev',
  trailingSlash: 'never',
  devToolbar: { enabled: false },
  build: { format: 'file' },
  vite: {
    // /__ensayo: base de datos de mentira para probar panel y reservas en local (solo `npm run dev`)
    plugins: [ensayo()],
    server: {
      // las fotos de prueba y las citas no deben recargar la web al guardarse
      watch: { ignored: ['**/public/subidas/**', '**/.ensayo/**'] },
    },
  },
});
