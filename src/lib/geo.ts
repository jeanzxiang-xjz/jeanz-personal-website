import { governanceGroups } from '../data/governance';
import { experience, site, skillGroups } from '../data/site';
import { formatDate, isoDate, KIND_LABEL, type Post, type Work } from './content';
import type { FaqItem } from './seo';

const escapeHtml = (raw: string): string =>
  raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/** 将终端语料中的轻量行内 Markdown（加粗、行内代码、纯链接）渲染为安全语义化 HTML */
function renderInlineMarkdown(text: string): string {
  return escapeHtml(text)
    .replace(/\*\*(.+?)\*\*/g, '<strong class="font-semibold text-foreground">$1</strong>')
    .replace(/`([^`]+)`/g, '<code class="rounded bg-muted px-1.5 py-0.5 font-mono text-[0.84em] text-foreground">$1</code>')
    .replace(
      /(https:\/\/[^\s<）)]+)/g,
      '<a href="$1" target="_blank" rel="noopener noreferrer" class="underline decoration-accent/50 underline-offset-4 hover:text-foreground">$1</a>',
    );
}

/** 将终端多段 Markdown 文本渲染为紧凑 HTML（用于 /about 静态折叠问答） */
export function renderFaqMarkdownToHtml(markdown: string): string {
  const blocks = markdown.trim().split(/\n{2,}/);
  return blocks
    .map((block) => {
      const trimmed = block.trim();
      if (!trimmed) return '';
      if (trimmed.startsWith('### ')) {
        return `<h4 class="mt-3 text-sm font-semibold text-foreground">${renderInlineMarkdown(trimmed.slice(4))}</h4>`;
      }
      const lines = trimmed.split('\n').map((line) => line.trim());
      if (lines.every((line) => /^-\s+/.test(line))) {
        const items = lines
          .map((line) => `<li>${renderInlineMarkdown(line.replace(/^-\s+/, ''))}</li>`)
          .join('');
        return `<ul class="list-disc space-y-1.5 pl-5">${items}</ul>`;
      }
      if (lines.every((line) => /^\d+\.\s+/.test(line))) {
        const items = lines
          .map((line) => `<li>${renderInlineMarkdown(line.replace(/^\d+\.\s+/, ''))}</li>`)
          .join('');
        return `<ol class="list-decimal space-y-1.5 pl-5">${items}</ol>`;
      }
      // 支持“1. **标题**\n正文”两行型条目块
      if (/^\d+\.\s+/.test(lines[0])) {
        const head = renderInlineMarkdown(lines[0]);
        const rest = lines.slice(1).map(renderInlineMarkdown).join('<br />');
        return `<p>${head}${rest ? `<br /><span class="text-foreground/80">${rest}</span>` : ''}</p>`;
      }
      return `<p>${lines.map(renderInlineMarkdown).join('<br />')}</p>`;
    })
    .filter(Boolean)
    .join('');
}

/** 去除 Markdown 标记，输出供 Schema.org FAQPage 使用的干净纯文本 */
export function stripMarkdownToPlain(markdown: string): string {
  return markdown
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const CURATED_ENGINEERING_NOTES: ReadonlyArray<{
  id: string;
  question: string;
  answerMarkdown: string;
  link?: { label: string; href: string };
}> = [
  {
    id: 'faq-ai-workflow',
    question: '用 AI 写代码很容易越改越乱，日常怎么把控多 Agent 协作的质量？',
    answerMarkdown:
      '自己踩过不少“一句话让 AI 生成整个项目、最后推倒重写”的坑之后，慢慢固定下四条很实在的习惯：\n\n' +
      '1. **动手前先聊透边界**：写第一行代码前先用 Plan 模式对齐目标、页面骨架与不做哪些事，能省掉一大半返工；\n' +
      '2. **拆小步子，按工具特长分工**：每一步只解决一件具体的小问题，让架构推理、界面还原或脚本校验各自用最顺手的工具；\n' +
      '3. **用工程确定性兜住随机性**：关键改动用独立会话做“挑刺式审查”，再配合类型检查、单测与构建脚本兜底；\n' +
      '4. **顺手沉淀模板**：每跑通一个项目，把验证过好用的提示词和排坑记录整理成可复用的 Skill 或文档。',
    link: { label: '阅读《Vibe Coding 个人开源网站搭建指南》完整步骤', href: '/blog/vibecoding-open-source-website' },
  },
  {
    id: 'faq-ai-determinism',
    question: '把大模型放进真实工具（比如个人记账）时，怎么避免算错数并兼顾隐私？',
    answerMarkdown:
      '核心思路是**把“确定性事实”和“模糊语义理解”拆开，不让大模型去干它不擅长的算术活**。以我做的开源账本 `My CFO Agent` 为例：\n\n' +
      '- **识别与入账靠本地确定性代码**：账单截图先经本地离线 `RapidOCR`（`ONNX Runtime`）提取文本，由规则解析金额、时间与单号并幂等写入 `SQLite`——不消耗 Token，同一张截图传几次也不会记重账；\n' +
      '- **大模型只做陌生归类与追问分析**：只有遇到没见过的商户才让模型辅助归类；日常用自然语言查账时，服务端只把裁剪后的汇总指标与近期流水片段喂给 `DeepSeek`，既保护原始截图隐私，又能保证每一笔数字算得准。',
    link: { label: '查看 My CFO Agent 的设计思路与数据流', href: '/projects/my-cfo-brain' },
  },
  {
    id: 'faq-tech-selection',
    question: '做大型团队系统和做个人独立项目，在技术选型上有什么不同取舍？',
    answerMarkdown:
      '我比较认同**“看场景选最好维护的工具，不为炫技堆砌复杂度”**：\n\n' +
      '- **团队大规模业务链路**：首要目标是稳定、可观测、出问题能快速退回安全状态。选型上偏向生态成熟的底座（如 `Java / Spring Cloud`、`RocketMQ / Kafka`、`Redis`），把监控对比、灰度分流与动态配置开关提前留好；\n' +
      '- **个人独立产品与开源小工具**：最大的阻力往往是“维护成本太高导致半途而废”。所以更偏爱 `Python + SQLite + Astro / React` 这类单机就能稳跑的轻量组合——一个账本或站点就是一个目录，备份、迁移和长期打理都很轻松。',
  },
  {
    id: 'faq-static-site',
    question: '这个个人网站为什么没有用重型全栈框架，而是做成纯静态？',
    answerMarkdown:
      '个人站最在意的其实是三件事：**打开快、国内网络稳、过两年再打开依然好维护**。\n\n' +
      '因此全站用 `Astro` 在构建期直出纯静态 HTML，直接调用各平台系统原生字体，不加载几 MB 的中文字体包或境外外链脚本；只有首屏交互终端和热力图滚入视口时才按需加载客户端脚本。平时写文章、更新作品只需要改对应的 Markdown 文件。',
    link: { label: '了解这个网站的技术选型细节', href: '/projects/this-site' },
  },
  {
    id: 'faq-connect',
    question: '平时对哪些话题感兴趣？什么情况下可以找我聊聊？',
    answerMarkdown:
      '很开心能通过代码和文字认识新朋友！如果你对 **AI 工具落地、后端系统架构、独立产品打磨** 感兴趣，或者在体验我的开源项目时遇到问题、有改进想法，都欢迎随时来信交流。\n\n' +
      '我目前常驻长沙，对于理念契合的团队机会、远程协作或技术探讨也保持开放——哪怕只是聊聊最近读到的好书、分享一条不错的骑行路线，也很欢迎。',
    link: { label: '写封邮件或在站内留个言', href: '/#contact' },
  },
];

/**
 * 输出平实、去功利化且对读者有实用参考价值的工程实践与交流问答：
 * 同时供 /about 静态折叠面板、Schema.org FAQPage 与 /llms-full.txt 共享。
 */
export function getProfileFaqs(): FaqItem[] {
  return CURATED_ENGINEERING_NOTES.map((item) => ({
    id: item.id,
    question: item.question,
    answerHtml: renderFaqMarkdownToHtml(item.answerMarkdown),
    plainAnswer: stripMarkdownToPlain(item.answerMarkdown),
    link: item.link,
  }));
}

/**
 * 清洗 MDX / Markdown 正文为高信噪比纯 Markdown（仅处理围栏代码块以外的 import 与 JSX 组件标签，绝不破坏代码与提示词示例）
 */
export function cleanMdxToMarkdown(body: string | undefined): string {
  if (!body) return '';
  const segments = body.split(/(```[\s\S]*?```)/g);

  const cleaned = segments
    .map((segment, index) => {
      // 奇数索引是围栏代码块，原样保留
      if (index % 2 === 1) return segment;

      return (
        segment
          // 移除顶层 ES Module import 语句
          .replace(/^\s*import\s+[\s\S]*?from\s+['"][^'"]+['"];?\s*$/gm, '')
          // 将 <Callout title="标题">内容</Callout> 转为标准 Markdown 引用块
          .replace(
            /<Callout\b[^>]*title=["']([^"']+)["'][^>]*>([\s\S]*?)<\/Callout>/g,
            (_m, title: string, inner: string) => {
              const lines = inner
                .trim()
                .split('\n')
                .map((line) => `> ${line.trim()}`)
                .join('\n');
              return `\n> **${title}**\n${lines}\n`;
            },
          )
          .replace(/<\/?Callout\b[^>]*>/g, '')
          // 移除多行或单行自闭合大写 JSX 组件（如 <ArticleIllustration ... />、<VibePipeline />）
          .replace(/<[A-Z][A-Za-z0-9]*\b[\s\S]*?\/>/g, '')
          // 将正文中少量内联 HTML 转为标准 Markdown
          .replace(/<strong>([\s\S]*?)<\/strong>/g, '**$1**')
          .replace(/<code>([\s\S]*?)<\/code>/g, '`$1`')
          // 清理多余空行
          .replace(/\n{3,}/g, '\n\n')
      );
    })
    .join('');

  return cleaned.trim();
}

/** 构建符合 llmstxt.org 规范的 /llms.txt 导航索引 */
export function buildLlmsIndexText(
  origin: string,
  works: ReadonlyArray<Work>,
  posts: ReadonlyArray<Post>,
): string {
  const lines: string[] = [
    `# ${site.cnName} (${site.handle})`,
    '',
    `> ${site.description}`,
    '',
    `- 角色定位：${site.roles.join(' / ')}`,
    `- 常驻城市：${site.location}${site.status ? `（${site.status}）` : ''}`,
    `- 联系邮箱：${site.email}`,
    `- GitHub：${site.socials[0]?.href ?? ''}`,
    `- 全量机器可读工程档案（单文件完整履历、技能矩阵、架构实践、作品与文章全文）：${origin}/llms-full.txt`,
    '',
    '## 核心页面 (Core Pages)',
    '',
    `- [首页与能力概览](${origin}/): 工程定位、核心履历摘要、五维技术栈矩阵、AI Token 消耗热力图与快速联系通道`,
    `- [关于与完整履历](${origin}/about/): 三段完整工程履历（独立开发 / 蚂蚁集团支付宝 / 国家电网）、55 项技术栈清单与常见问答`,
    `- [在线简历 PDF](${origin}/resume.pdf): 可直接下载打印的标准一页/多页简历 PDF`,
    `- [全部作品](${origin}/projects/): 独立设计、研发并上线的开源产品与工具`,
    `- [全部文章](${origin}/blog/): 系统架构、多 Agent 协同研发工作流与 Vibe Coding 工程复盘`,
    `- [RSS 订阅源](${origin}/rss.xml): 博客文章全文 RSS Feed`,
    '',
    '## 代表作品 (Projects)',
    '',
    ...works.map((work) => {
      const extras = [
        KIND_LABEL[work.data.kind],
        work.data.stars ? `${work.data.stars}+ GitHub Stars` : '',
        work.data.repo ? `Repo: ${work.data.repo}` : '',
        work.data.demo ? `Demo: ${work.data.demo}` : '',
      ]
        .filter(Boolean)
        .join(' · ');
      return `- [${work.data.title}](${origin}/projects/${work.id}/): ${work.data.summary}${extras ? ` (${extras})` : ''}`;
    }),
    '',
    '## 技术文章 (Articles)',
    '',
    ...posts.map(
      (post) =>
        `- [${post.data.title}](${origin}/blog/${post.id}/) (${isoDate(post.data.pubDate)}): ${post.data.description}`,
    ),
    '',
  ];

  return lines.join('\n');
}

/** 构建单文件全景 Markdown 档案 /llms-full.txt，供大模型联网检索与 AI 招聘 Sourcing Agent 一次性完整读取 */
export function buildLlmsFullText(
  origin: string,
  works: ReadonlyArray<Work>,
  posts: ReadonlyArray<Post>,
): string {
  const faqs = getProfileFaqs();
  const sections: string[] = [];

  sections.push(
    [
      `# ${site.cnName} (${site.handle}) — 全量工程档案与知识库`,
      '',
      `> ${site.description}`,
      '',
      '## 1. 基本信息与联系方式',
      '',
      `- **姓名**：${site.cnName}（英文标识：${site.handle} / ${site.name}）`,
      `- **定位**：${site.roles.join('｜')}`,
      `- **工程信条**：${site.motto}`,
      `- **常驻城市**：中国 · ${site.location}`,
      ...(site.status ? [`- **当前状态**：${site.status}（本地或远程交流合作均可）`] : []),
      `- **个人主站**：${origin}/`,
      `- **完整简历页**：${origin}/about/ （PDF 下载：${origin}/resume.pdf）`,
      `- **联系邮箱**：${site.email}`,
      ...site.socials.map((s) => `- **${s.label}**：${s.href}`),
      `- **AI Token 活跃主页**：${site.tokensCi.profileUrl}`,
    ].join('\n'),
  );

  sections.push(
    [
      '## 2. 核心工程履历（量化成果）',
      '',
      ...experience.map((job) =>
        [
          `### ${job.org} · ${job.role}（${job.period}｜${job.duration}）`,
          `- **业务领域**：${job.domain}`,
          `- **标志性成果**：${job.achievement.subject} — ${job.achievement.result}`,
          `- **核心概述**：${job.summary}`,
          `- **关键交付**：`,
          ...job.points.map((pt) => `  - ${pt}`),
          `- **技术专长（${job.expertise.title}）**：${job.expertise.summary}`,
          `- **关联标签**：${job.expertise.tags.join('、')}`,
        ].join('\n'),
      ),
    ].join('\n\n'),
  );

  sections.push(
    [
      '## 3. 五维技术栈矩阵',
      '',
      ...skillGroups.map((group) =>
        [
          `### ${group.id} ${group.title}（${group.subtitle}）`,
          ...group.sections.map(
            (sec) => `- **${sec.label}**：${sec.items.map((item) => item.name).join('、')}`,
          ),
        ].join('\n'),
      ),
    ].join('\n\n'),
  );

  sections.push(
    [
      '## 4. 分布式微服务与高可用架构治理实践',
      '',
      ...governanceGroups.map((group) =>
        [
          `### ${group.title}`,
          ...group.practices.map(
            (p) =>
              `- **${p.title}**\n  - 设计初衷：${p.design}\n  - 核心机制：${p.mechanism}\n  - 达成目标：${p.goal}${p.technologies.length > 0 ? `\n  - 关联技术：${p.technologies.join('、')}` : ''}`,
          ),
        ].join('\n'),
      ),
    ].join('\n\n'),
  );

  sections.push(
    [
      '## 5. 常见深度问答 (FAQ)',
      '',
      ...faqs.map((faq) => `### Q: ${faq.question}\n\n${faq.plainAnswer}`),
    ].join('\n\n'),
  );

  sections.push(
    [
      '## 6. 代表作品详情',
      '',
      ...works.map((work) => {
        const metaLines = [
          `- **项目地址**：${origin}/projects/${work.id}/`,
          `- **类型**：${KIND_LABEL[work.data.kind]}`,
          `- **角色**：${work.data.role}`,
          work.data.repo ? `- **开源仓库**：${work.data.repo}` : '',
          work.data.demo ? `- **在线演示**：${work.data.demo}${work.data.demoCode ? `（体验码：${work.data.demoCode}）` : ''}` : '',
          work.data.stars ? `- **GitHub Stars**：${work.data.stars}+` : '',
          work.data.stack.length > 0 ? `- **技术栈**：${work.data.stack.join('、')}` : '',
          work.data.highlights.length > 0
            ? `- **核心亮点**：\n${work.data.highlights.map((h) => `  - ${h}`).join('\n')}`
            : '',
        ]
          .filter(Boolean)
          .join('\n');

        return [
          `### ${work.data.title}`,
          '',
          `> ${work.data.summary}`,
          '',
          metaLines,
          '',
          cleanMdxToMarkdown(work.body),
        ].join('\n');
      }),
    ].join('\n\n---\n\n'),
  );

  if (posts.length > 0) {
    sections.push(
      [
        '## 7. 技术文章与工程复盘全文',
        '',
        ...posts.map((post) =>
          [
            `### ${post.data.title}`,
            '',
            `- **原文链接**：${origin}/blog/${post.id}/`,
            `- **发布日期**：${formatDate(post.data.pubDate)}${post.data.updatedDate ? `（更新于 ${formatDate(post.data.updatedDate)}）` : ''}`,
            `- **标签**：${post.data.tags.join('、')}`,
            `- **摘要**：${post.data.description}`,
            '',
            cleanMdxToMarkdown(post.body),
          ].join('\n'),
        ),
      ].join('\n\n---\n\n'),
    );
  }

  return `${sections.join('\n\n---\n\n')}\n`;
}
