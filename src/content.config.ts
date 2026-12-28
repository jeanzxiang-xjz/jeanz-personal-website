import { defineCollection } from 'astro:content';
import { z } from 'astro/zod';
import { glob } from 'astro/loaders';

/** 作品：产品、工具、Skill、开源项目。一个文件一个作品 */
const works = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/works' }),
  schema: ({ image }) =>
    z.object({
      title: z.string(),
      /** 一句话说明：为谁解决了什么问题 */
      summary: z.string(),
      kind: z.enum(['product', 'tool', 'skill', 'site']),
      role: z.string(),
      period: z.string().optional(),
      stack: z.array(z.string()).default([]),
      /** 首页和列表上展示的 2-4 条亮点 */
      highlights: z.array(z.string()).default([]),
      cover: image().optional(),
      coverAlt: z.string().optional(),
      video: z.string().optional(),
      videoPoster: z.string().optional(),
      repo: z.url().optional(),
      demo: z.url().optional(),
      demoCode: z.string().optional(),
      /** GitHub Star 数。手动维护，更新时改这里 */
      stars: z.number().int().optional(),
      featured: z.boolean().default(false),
      /** 数字越小越靠前 */
      order: z.number().default(100),
      draft: z.boolean().default(false),
    }),
});

/** 文章 */
const posts = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/posts' }),
  schema: ({ image }) =>
    z.object({
      title: z.string(),
      description: z.string(),
      pubDate: z.coerce.date(),
      updatedDate: z.coerce.date().optional(),
      category: z.string().optional(),
      cover: image().optional(),
      coverAlt: z.string().optional(),
      series: z.string().optional(),
      seriesPart: z.number().int().positive().optional(),
      tags: z.array(z.string()).default([]),
      draft: z.boolean().default(false),
    }),
});

export const collections = { works, posts };
