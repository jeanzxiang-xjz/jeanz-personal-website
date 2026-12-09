import type { APIContext } from 'astro';
import { site } from '../../data/site';
import { estimateReadingTime, getPosts, getWorks, isoDate, KIND_LABEL } from '../../lib/content';
import { renderOgCardPng, type OgCardSpec } from '../../lib/og';

export async function getStaticPaths() {
  const [works, posts] = await Promise.all([getWorks(), getPosts()]);

  const entries: Array<{ params: { slug: string }; props: { spec: OgCardSpec } }> = [
    {
      params: { slug: 'about' },
      props: {
        spec: {
          eyebrow: 'ABOUT & NOTES',
          title: `${site.cnName}（${site.handle}）· 关于与履历`,
          description:
            '一名热爱生活的软件工程师与独立开发者。八年后端开发与系统架构经验，喜欢把日常痛点做成轻盈好用的工具。',
          badges: ['分布式架构', '微服务治理', 'AI 智能体实践', '全栈独立开发'],
        },
      },
    },
  ];

  for (const work of works) {
    entries.push({
      params: { slug: `projects/${work.id}` },
      props: {
        spec: {
          eyebrow: work.data.stars
            ? `${KIND_LABEL[work.data.kind]} · ★ ${work.data.stars}+`
            : `PROJECT · ${KIND_LABEL[work.data.kind]}`,
          title: work.data.title,
          description: work.data.summary,
          badges: work.data.stack.slice(0, 5),
          metaRight: work.data.repo ? 'Open Source' : undefined,
        },
      },
    });
  }

  for (const post of posts) {
    const minutes = estimateReadingTime(post.body);
    entries.push({
      params: { slug: `blog/${post.id}` },
      props: {
        spec: {
          eyebrow: `TECH ARTICLE · ${minutes} MIN READ`,
          title: post.data.title,
          description: post.data.description,
          badges: post.data.tags,
          metaRight: isoDate(post.data.pubDate),
        },
      },
    });
  }

  return entries;
}

export async function GET(context: APIContext) {
  const { spec } = context.props as { spec: OgCardSpec };
  const png = await renderOgCardPng(spec);

  return new Response(new Uint8Array(png), {
    headers: {
      'Content-Type': 'image/png',
      'Cache-Control': 'public, max-age=604800',
    },
  });
}
