import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config';

// Iconos de la PWA a partir de public/icon.svg (npm run icons).
// Los que el móvil recorta (Android en círculo, iPhone) llevan alrededor el crema del azulejo en vez de blanco.
const cream = { background: '#f4eedf', fit: 'contain' as const };

export default defineConfig({
  preset: {
    ...minimal2023Preset,
    maskable: { ...minimal2023Preset.maskable, padding: 0.12, resizeOptions: cream },
    apple: { ...minimal2023Preset.apple, padding: 0.04, resizeOptions: cream },
  },
  images: ['public/icon.svg'],
});
