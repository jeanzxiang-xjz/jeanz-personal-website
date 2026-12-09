import rss from '@astrojs/rss';
import type { APIContext } from 'astro';
import { site } from '../data/site';
import { getPosts } from '../lib/content';
import { cleanMdxToMarkdown } from '../lib/geo';
import { normalizeOrigin } from '../lib/seo';

const escapeHtml = (raw: string): string =>
  raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

function inlineMdToHtml(text: string, origin: string): string {
  return escapeHtml(text)
    .replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (_m, alt: string, src: string) => {
      if (src.startsWith('.')) return '';
      const resolved = src.startsWith('/') ? `${origin}${src}` : src;
      return `<img src="${resolved}" alt="${alt}" />`;
    })
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_m, label: string, href: string) => {
      const resolved = href.startsWith('/') ? `${origin}${href}` : href;
      return `<a href="${resolved}">${label}</a>`;
    })
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/`([^`]+)`/g, '<code>$1</code>');
}

/** 将清洗后的 Markdown 转为语义化 HTML，供 RSS <content:encoded> 全文聚合器与阅读器订阅 */
function markdownToRssHtml(md: string, origin: string, articleUrl: string): string {
  const segments = md.split(/(```[\s\S]*?```)/g);
  const parts: string[] = [];

  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    if (i % 2 === 1) {
      const match = seg.match(/^```([A-Za-z0-9_-]*)\n([\s\S]*?)```$/);
      const code = match ? match[2] : seg.replace(/^```|```$/g, '');
      parts.push(`<pre><code>${escapeHtml(code.trimEnd())}</code></pre>`);
      continue;
    }

    const blocks = seg.trim().split(/\n{2,}/);
    for (const rawBlock of blocks) {
      const block = rawBlock.trim();
      if (!block) continue;
      if (block === '---') {
        parts.push('<hr />');
        continue;
      }
      const heading = block.match(/^(#{1,4})\s+(.+)$/);
      if (heading) {
        const level = Math.min(4, heading[1].length);
        parts.push(`<h${level}>${inlineMdToHtml(heading[2], origin)}</h${level}>`);
        continue;
      }
      const lines = block.split('\n');
      if (lines.every((l) => /^>\s?/.test(l.trim()))) {
        const quoteBody = lines.map((l) => inlineMdToHtml(l.trim().replace(/^>\s?/, ''), origin)).join('<br />');
        parts.push(`<blockquote><p>${quoteBody}</p></blockquote>`);
        continue;
      }
      if (lines.every((l) => /^[-*]\s+/.test(l.trim()))) {
        const li = lines
          .map((l) => `<li>${inlineMdToHtml(l.trim().replace(/^[-*]\s+/, ''), origin)}</li>`)
          .join('');
        parts.push(`<ul>${li}</ul>`);
        continue;
      }
      if (lines.every((l) => /^\d+\.\s+/.test(l.trim()))) {
        const li = lines
          .map((l) => `<li>${inlineMdToHtml(l.trim().replace(/^\d+\.\s+/, ''), origin)}</li>`)
          .join('');
        parts.push(`<ol>${li}</ol>`);
        continue;
      }
      parts.push(`<p>${lines.map((l) => inlineMdToHtml(l.trim(), origin)).join('<br />')}</p>`);
    }
  }

  parts.push(
    `<hr /><p>原文含完整交互式架构图与可复制组件：<a href="${articleUrl}">${articleUrl}</a>（作者：${escapeHtml(site.cnName)} / ${escapeHtml(site.handle)}）</p>`,
  );

  return parts.join('\n');
}

export async function GET(context: APIContext) {
  const origin = normalizeOrigin(context.site);
  const posts = await getPosts();

  return rss({
    title: `${site.cnName} (${site.handle}) 的技术文章`,
    description: site.description,
    site: `${origin}/`,
    items: posts.map((post) => {
      const link = `/blog/${post.id}/`;
      const fullUrl = `${origin}${link}`;
      const cleanedMd = cleanMdxToMarkdown(post.body);
      return {
        title: post.data.title,
        description: post.data.description,
        pubDate: post.data.pubDate,
        author: `${site.email} (${site.cnName})`,
        categories: [...post.data.tags],
        link,
        content: markdownToRssHtml(cleanedMd, origin, fullUrl),
      };
    }),
    customData: `<language>zh-cn</language><atom:link href="${origin}/rss.xml" rel="self" type="application/rss+xml" xmlns:atom="http://www.w3.org/2005/Atom" />`,
  });
}
