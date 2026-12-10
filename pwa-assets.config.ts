import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config';

const BG = '#F2B8A2';

export default defineConfig({
  headLinkOptions: { preset: '2023' },
  preset: {
    ...minimal2023Preset,
    apple: { ...minimal2023Preset.apple, resizeOptions: { background: BG } },
    maskable: { ...minimal2023Preset.maskable, resizeOptions: { background: BG } },
  },
  images: ['public/icon.svg'],
});
