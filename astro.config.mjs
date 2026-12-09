// @ts-check
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';
import { devContactPlugin } from './scripts/dev-contact-plugin.mjs';

// 正式域名：默认使用 https://me.jeanzcfo.cn，亦可在构建时通过 SITE_URL 覆盖
// sitemap、RSS、JSON-LD、llms.txt 和 canonical 链接均依赖它
const DEFAULT_SITE_URL = 'https://me.jeanzcfo.cn';
const site = (process.env.SITE_URL?.trim() || DEFAULT_SITE_URL).replace(/\/+$/, '');

if (process.argv.includes('build') && /example\.com/i.test(site)) {
  throw new Error(`SITE_URL 不能使用占位域名 (${site})，请配置正式线上域名。`);
}

// https://astro.build/config
export default defineConfig({
  site,
  integrations: [
    react(),
    mdx(),
    sitemap({
      filter: (page) => !/\/404\/?$/.test(page),
      serialize(item) {
        const { pathname } = new URL(item.url);
        if (pathname === '/') return { ...item, priority: 1.0 };
        if (['/about/', '/projects/', '/blog/'].includes(pathname)) {
          return { ...item, priority: 0.9 };
        }
        return { ...item, priority: 0.8 };
      },
    }),
  ],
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
