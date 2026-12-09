import { experience, site, skillGroups } from '../data/site';
import type { Post, Work } from './content';

export interface FaqItem {
  id: string;
  question: string;
  /** 支持轻量 Markdown（如 **加粗** 与 `code`）的展示答案 */
  answerHtml: string;
  /** 供 JSON-LD FAQPage 与 llms.txt 使用的纯文本答案 */
  plainAnswer: string;
  link?: { label: string; href: string };
}

/** 序列化 JSON-LD 并转义 `<`，杜绝内嵌文本意外截断 `<script>` 标签 */
export function serializeJsonLd(data: Record<string, unknown>): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

export function normalizeOrigin(siteUrl?: URL | string): string {
  const raw = siteUrl ? String(siteUrl) : site.url;
  return raw.replace(/\/+$/, '');
}

/** 全站唯一复用的个人实体节点（Person），将中文真名、英文 Handle、履历技能与社交主页锚定为同一知识图谱节点 */
export function buildPersonNode(origin: string): Record<string, unknown> {
  const allSkills = skillGroups.flatMap((group) => [
    group.title,
    ...group.items.map((item) => item.name),
  ]);
  const knowsAbout = [...new Set([...site.keywords, ...allSkills])];
  const sameAs = [
    ...site.socials.map((social) => social.href),
    site.tokensCi.profileUrl,
  ].filter(Boolean);

  return {
    '@type': 'Person',
    '@id': `${origin}/#person`,
    name: site.cnName,
    alternateName: [site.handle, site.name, `${site.cnName} (${site.handle})`],
    url: `${origin}/`,
    mainEntityOfPage: `${origin}/about/`,
    image: `${origin}/og.png`,
    jobTitle: [...site.roles],
    description: site.description,
    email: `mailto:${site.email}`,
    address: {
      '@type': 'PostalAddress',
      addressLocality: site.location,
      addressCountry: 'CN',
    },
    knowsLanguage: ['zh-CN', 'en'],
    knowsAbout,
    hasOccupation: experience.map((job) => ({
      '@type': 'Occupation',
      name: job.role,
      description: `${job.org}（${job.period}）：${job.summary}`,
      skills: job.expertise.tags.join(', '),
    })),
    sameAs,
  };
}

export function buildWebSiteNode(origin: string): Record<string, unknown> {
  return {
    '@type': 'WebSite',
    '@id': `${origin}/#website`,
    url: `${origin}/`,
    name: `${site.cnName} (${site.handle})`,
    alternateName: [site.title, `${site.cnName}的个人网站`, `${site.handle} Personal Website`],
    description: site.description,
    inLanguage: 'zh-CN',
    author: { '@id': `${origin}/#person` },
    publisher: { '@id': `${origin}/#person` },
  };
}

export function buildBreadcrumbNode(
  origin: string,
  items: ReadonlyArray<{ name: string; path: string }>,
): Record<string, unknown> {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.name,
      item: new URL(item.path, `${origin}/`).toString(),
    })),
  };
}

/** 首页 JSON-LD：WebSite + Person + ProfilePage + 代表作品清单 */
export function buildHomeGraph(origin: string, works: Work[]): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      buildWebSiteNode(origin),
      buildPersonNode(origin),
      {
        '@type': 'ProfilePage',
        '@id': `${origin}/#profilepage`,
        url: `${origin}/`,
        name: site.title,
        description: site.description,
        inLanguage: 'zh-CN',
        isPartOf: { '@id': `${origin}/#website` },
        mainEntity: { '@id': `${origin}/#person` },
      },
      {
        '@type': 'ItemList',
        name: `${site.cnName}的代表作品`,
        itemListElement: works.map((work, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          name: work.data.title,
          description: work.data.summary,
          url: `${origin}/projects/${work.id}/`,
        })),
      },
    ],
  };
}

/** 关于与完整履历页 JSON-LD：Person + ProfilePage + BreadcrumbList + FAQPage */
export function buildAboutGraph(origin: string, faqs: ReadonlyArray<FaqItem>): Record<string, unknown> {
  const graph: Record<string, unknown>[] = [
    buildPersonNode(origin),
    {
      '@type': 'ProfilePage',
      '@id': `${origin}/about/#profilepage`,
      url: `${origin}/about/`,
      name: `关于与履历 · ${site.cnName} (${site.handle})`,
      description: `${site.cnName}（${site.handle}）的完整工程履历、五维技术栈矩阵、代表作品与合作问答。`,
      inLanguage: 'zh-CN',
      isPartOf: { '@id': `${origin}/#website` },
      mainEntity: { '@id': `${origin}/#person` },
    },
    buildBreadcrumbNode(origin, [
      { name: '首页', path: '/' },
      { name: '关于与履历', path: '/about/' },
    ]),
  ];

  if (faqs.length > 0) {
    graph.push({
      '@type': 'FAQPage',
      '@id': `${origin}/about/#faq`,
      mainEntity: faqs.map((faq) => ({
        '@type': 'Question',
        name: faq.question,
        acceptedAnswer: {
          '@type': 'Answer',
          text: faq.plainAnswer,
        },
      })),
    });
  }

  return {
    '@context': 'https://schema.org',
    '@graph': graph,
  };
}

/** 作品列表 / 文章列表页 JSON-LD */
export function buildCollectionGraph(
  origin: string,
  options: {
    title: string;
    description: string;
    path: string;
    items: ReadonlyArray<{ name: string; description: string; path: string }>;
  },
): Record<string, unknown> {
  const pageUrl = new URL(options.path, `${origin}/`).toString();
  return {
    '@context': 'https://schema.org',
    '@graph': [
      buildPersonNode(origin),
      {
        '@type': 'CollectionPage',
        '@id': `${pageUrl}#collection`,
        url: pageUrl,
        name: `${options.title} · ${site.cnName} (${site.handle})`,
        description: options.description,
        inLanguage: 'zh-CN',
        isPartOf: { '@id': `${origin}/#website` },
        author: { '@id': `${origin}/#person` },
        mainEntity: {
          '@type': 'ItemList',
          itemListElement: options.items.map((item, idx) => ({
            '@type': 'ListItem',
            position: idx + 1,
            name: item.name,
            description: item.description,
            url: new URL(item.path, `${origin}/`).toString(),
          })),
        },
      },
      buildBreadcrumbNode(origin, [
        { name: '首页', path: '/' },
        { name: options.title, path: options.path },
      ]),
    ],
  };
}

/** 作品详情页 JSON-LD：SoftwareSourceCode + BreadcrumbList */
export function buildProjectGraph(
  origin: string,
  work: Work,
  ogImageUrl: string,
): Record<string, unknown> {
  const pagePath = `/projects/${work.id}/`;
  const pageUrl = `${origin}${pagePath}`;
  const projectNode: Record<string, unknown> = {
    '@type': 'SoftwareSourceCode',
    '@id': `${pageUrl}#software`,
    name: work.data.title,
    description: work.data.summary,
    url: work.data.demo ?? pageUrl,
    mainEntityOfPage: pageUrl,
    image: ogImageUrl,
    inLanguage: 'zh-CN',
    author: { '@id': `${origin}/#person` },
    creator: { '@id': `${origin}/#person` },
    programmingLanguage: [...work.data.stack],
    keywords: [work.data.title, ...work.data.stack, site.cnName, site.handle].join(', '),
  };

  if (work.data.repo) {
    projectNode.codeRepository = work.data.repo;
  }

  return {
    '@context': 'https://schema.org',
    '@graph': [
      buildPersonNode(origin),
      projectNode,
      buildBreadcrumbNode(origin, [
        { name: '首页', path: '/' },
        { name: '作品', path: '/projects/' },
        { name: work.data.title, path: pagePath },
      ]),
    ],
  };
}

/** 统计 Markdown/MDX 纯文本字数（中文字数 + 英文词数），供 TechArticle wordCount 使用 */
export function countArticleWords(body: string | undefined): number {
  if (!body) return 0;
  const stripped = body
    .replace(/^---[\s\S]*?---\s*/, '')
    .replace(/^import\s+.*$/gm, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '');
  const cjk = (stripped.match(/[\u4e00-\u9fff\u3040-\u30ff]/g) ?? []).length;
  const latin = (stripped.replace(/[\u4e00-\u9fff\u3040-\u30ff]/g, ' ').match(/[A-Za-z0-9_.-]+/g) ?? []).length;
  return cjk + latin;
}

/** 文章详情页 JSON-LD：TechArticle + BreadcrumbList */
export function buildArticleGraph(
  origin: string,
  post: Post,
  ogImageUrl: string,
): Record<string, unknown> {
  const pagePath = `/blog/${post.id}/`;
  const pageUrl = `${origin}${pagePath}`;
  const publishedIso = post.data.pubDate.toISOString();
  const modifiedIso = (post.data.updatedDate ?? post.data.pubDate).toISOString();
  const wordCount = countArticleWords(post.body);

  return {
    '@context': 'https://schema.org',
    '@graph': [
      buildPersonNode(origin),
      {
        '@type': 'TechArticle',
        '@id': `${pageUrl}#article`,
        mainEntityOfPage: pageUrl,
        url: pageUrl,
        headline: post.data.title,
        name: post.data.title,
        description: post.data.description,
        image: [ogImageUrl],
        datePublished: publishedIso,
        dateModified: modifiedIso,
        inLanguage: 'zh-CN',
        author: { '@id': `${origin}/#person` },
        publisher: { '@id': `${origin}/#person` },
        keywords: [...post.data.tags, site.cnName, site.handle].join(', '),
        ...(wordCount > 0 ? { wordCount } : {}),
      },
      buildBreadcrumbNode(origin, [
        { name: '首页', path: '/' },
        { name: '文章', path: '/blog/' },
        { name: post.data.title, path: pagePath },
      ]),
    ],
  };
}
