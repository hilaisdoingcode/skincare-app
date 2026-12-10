import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config';

const BG = '#012169';

export default defineConfig({
  headLinkOptions: { preset: '2023' },
  preset: {
    ...minimal2023Preset,
    apple: { ...minimal2023Preset.apple, padding: 0, resizeOptions: { background: BG } },
    maskable: { ...minimal2023Preset.maskable, padding: 0, resizeOptions: { background: BG } },
  },
  images: ['public/icon.svg'],
});
