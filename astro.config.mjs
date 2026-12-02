// @ts-check
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';
import { devContactPlugin } from './scripts/dev-contact-plugin.mjs';

// 正式域名：构建时用环境变量传入，例如 SITE_URL=https://your-domain.com pnpm build
// sitemap、RSS 和 canonical 链接都依赖它
const site = process.env.SITE_URL ?? 'https://example.com';

// https://astro.build/config
export default defineConfig({
  site,
  integrations: [react(), mdx(), sitemap()],
  vite: {
    plugins: [tailwindcss(), devContactPlugin()],
  },
  markdown: {
    shikiConfig: {
      // 代码块同时输出浅色与深色两套颜色，由 CSS 按主题切换
      themes: { light: 'github-light', dark: 'github-dark' },
      defaultColor: false,
    },
  },
});
