export const CLAUDE_CODE_MASCOT_SIZE = { width: 22, height: 14 } as const;

export const CLAUDE_CODE_MASCOT_BODY: readonly [number, number, number, number][] = [
  [2, 0, 18, 10],
  [0, 4, 22, 3],
  [3, 10, 2, 4],
  [7, 10, 2, 4],
  [13, 10, 2, 4],
  [17, 10, 2, 4],
];

export const CLAUDE_CODE_MASCOT_EYES: readonly [number, number, number, number][] = [
  [6, 2, 2, 3],
  [14, 2, 2, 3],
];

export const CLAUDE_CODE_SPINNER_FRAMES = ['·', '✢', '✳', '✶', '✻', '✽'] as const;
export const CLAUDE_CODE_SPINNER_INTERVAL_MS = 120;
export const CLAUDE_CODE_RESULT_GLYPH = '⎿';

export const CLAUDE_CODE_TIMING = {
  thinkMs: 1050,
  toolMs: 820,
  chunkMs: 34,
  punctuationPauseMs: 95,
  typeCharMs: 42,
  reducedMaxMs: 50,
  tickMs: 1000,
} as const;

export type ClaudeCodeMode = 'bypass' | 'auto' | 'plan' | 'accept-edits' | 'manual';

export const CLAUDE_CODE_MODE_ORDER: ClaudeCodeMode[] = [
  'bypass',
  'auto',
  'plan',
  'accept-edits',
  'manual',
];

export const CLAUDE_CODE_MODES: Record<
  ClaudeCodeMode,
  { label: string; cycles: boolean; tone: string }
> = {
  bypass: {
    label: '⏵⏵ bypass permissions on',
    cycles: true,
    tone: 'bypass',
  },
  auto: {
    label: '⏵⏵ auto mode on',
    cycles: true,
    tone: 'auto',
  },
  plan: {
    label: '⏸ plan mode on',
    cycles: true,
    tone: 'plan',
  },
  'accept-edits': {
    label: '⏵⏵ accept edits on',
    cycles: true,
    tone: 'accept',
  },
  manual: {
    label: '? for shortcuts',
    cycles: false,
    tone: 'manual',
  },
};

export interface CareerModel {
  id: string;
  name: string;
  tier: string;
  period: string;
  description: string;
}

export const CAREER_MODELS: CareerModel[] = [
  {
    id: 'indie-4.6',
    name: 'Indie AI Builder 4.6',
    tier: 'Full-Stack · Multi-Agent',
    period: '2026.05–至今',
    description: '单人 + 多 Agent 产研闭环，代表作 My CFO Agent (100+ Stars)',
  },
  {
    id: 'alipay-3.5',
    name: 'Alipay Senior Backend 3.5',
    tier: 'High Concurrency · 99.99% SLA',
    period: '2023.10–2026.05',
    description: '蚂蚁集团支付宝首页内容供给与商业化万级并发核心底座',
  },
  {
    id: 'sgcc-2.0',
    name: 'State Grid Architect 2.0',
    tier: '8M DAU Gateway · Security',
    period: '2018.06–2023.10',
    description: '网上国网 800 万日活企业级网关、跨网安全穿透与全国缴费峰值保障',
  },
];

export const terminalProfile = {
  title: 'Terminal — ~/jeanz/introduction',
  version: 'v2.1.63',
  cwd: '~/jeanz/introduction',
  whatsNew: 'Welcome! Type `/` to browse commands, or ask anything about Jeanz.',
  hooks: [
    'SessionStart: loaded profile.md, 3 career models & my-cfo-agent repo',
  ],
  starterTips: [
    { cmd: '/about', desc: '一句话认识我 — 定位、现状与工程信条' },
    { cmd: '/experience', desc: '生涯履历 — 国家电网 · 蚂蚁支付宝 · 独立开发' },
    { cmd: '/cfo', desc: '开源作品 — My CFO Agent 自动入账、可对话私人账本' },
    { cmd: '/workflow', desc: 'AI 研发流 — 单人 + 多 Agent 协同交付飞轮' },
    { cmd: '/skills', desc: '技术选型雷达 — 分布式底座与全栈 AI 工具链' },
    { cmd: '/contact', desc: '合作与联系 — 适合切入的挑战与直接发信' },
  ],
} as const;

export interface ToolCallSpec {
  id: string;
  tool: string;
  arg?: string;
  result: string;
  detail?: string;
}

export interface TodoSpec {
  label: string;
  status: 'done' | 'active' | 'todo';
}

export interface ScriptedReply {
  key: string;
  command: string;
  aliases: string[];
  description: string;
  category: 'profile' | 'system' | 'fun';
  spinnerVerb: string;
  summaryVerb: string;
  tip: string;
  todos?: TodoSpec[];
  commands: ToolCallSpec[];
  answer: string;
  link?: { label: string; href: string };
  keywords: string[];
}

export const SCRIPTED_REPLIES: ScriptedReply[] = [
  {
    key: 'about',
    command: '/about',
    aliases: ['/whoami', '/summary', '/intro'],
    description: '一句话认识 Jeanz — 背景、近况与代表作',
    category: 'profile',
    spinnerVerb: 'Reading',
    summaryVerb: 'Cogitated',
    tip: 'Tip: Click any tool line marked (click to expand) to inspect raw files',
    commands: [
      {
        id: 'read-about',
        tool: 'Read',
        arg: 'profile/about.md',
        result: 'Read 28 lines',
        detail:
          'name: 向竞之 (Jeanz)\n' +
          'location: 长沙 · 接受新的工作机会（本地 / 远程 / 架构顾问）\n' +
          'roles: 后端架构师｜全栈AI开发者\n' +
          'motto: "Open minds build better Product."',
      },
    ],
    answer:
      '你好，我是 **向竞之 (Jeanz)**，目前常驻长沙。\n\n' +
      '我有 **8 年 Java 后端架构与微服务治理经验**，经手过国民级App应用初始设计，也交付过大厂项目。\n\n' +
      '**懂设计，懂实现，能用好 AI agent，**也能独自把产品由 0 做到 1。\n\n' +
      '现在是一名 **独立全栈 AI 开发者**，用「多 Agent 协同编排 + CI/CD流水线」一个人打通从产品设计、前后端研发到上线开源的全链路。',
    link: { label: '查看完整关于与简历页', href: '/about' },
    keywords: ['你是谁', '介绍', '关于', '名字', '向竞之', 'jeanz', 'about', 'whoami', '你好', 'hi', 'hello', '背景'],
  },
  {
    key: 'experience',
    command: '/experience',
    aliases: ['/exp', '/work', '/career'],
    description: '三段核心工程履历与高并发架构排障现场',
    category: 'profile',
    spinnerVerb: 'Spelunking',
    summaryVerb: 'Worked',
    tip: 'Tip: Run `/model` to switch career eras as AI models',
    commands: [
      {
        id: 'read-career',
        tool: 'Read',
        arg: 'profile/career-highlights.md',
        result: 'Read 54 lines',
        detail:
          '[2026.05–至今] 独立开发者 · 全栈 AI 应用与开源实践 (My CFO Agent 100+ Stars)\n' +
          '[2023.10–2026.05] 蚂蚁集团·支付宝 · 高级后台开发（首页万级并发商业化投放框架 / 99.99% SLA）\n' +
          '[2018.06–2023.10] 国家电网 · 架构师/Java开发（800万日活企业级网关 / 22省单日97.32万笔缴费峰值）',
      },
      {
        id: 'grep-sla',
        tool: 'Search',
        arg: 'pattern: "高并发解耦|跨网穿透", path: arch/',
        result: 'Found 3 architecture postmortems',
        detail:
          '1. 支付宝大促洪峰：将毫秒级卡片首屏展示与耗时权益补全异步解耦，连续多年零重大故障\n' +
          '2. 网上国网跨网穿透：在电力物理隔离网络下实现 <200ms 网关响应与高并发写入热点削峰\n' +
          '3. 平台化沉淀：自研分布式调度、跨网穿透、标准工程库，获评集团「五四青年模范」',
      },
    ],
    answer:
      '我的工程底色来自两段大体量系统的打磨，以及现在的独立全栈经验：\n\n' +
      '1. **蚂蚁集团 · 支付宝（2023–2026）**：负责支付宝首页 `短视频内容供给板块`。输出 **内容圈选平台 与 热点推送平台**，支撑站外爆款视频内容引入与首刷 Top10 推荐，彻底解放运营人力，实现 **热点小时级自动上线**。\n\n' +
      '2. **国家电网（2018–2023）**：国民应用 **「网上国网」App** 架构组成员，负责 **800 万日活企业级微服务网关 与 内外网请求穿透底座**（响应 `<200ms`），也负责活动日驻场保障，护航全国 22 省单日峰值 **97.32 万笔 (2.4 亿元) ** 民生电力缴费。\n\n' +
      '3. **独立全栈开发（2026–至今）**：独立开发个人消费智能体 **My CFO Agent**，让支付后的账单自动归类，变成能分析、能追问的个人现金流系统，已上线公测。',
    link: { label: '跳转到首页工程履历详情', href: '/#career' },
    keywords: ['履历', '经历', '工作', '支付宝', '蚂蚁', '国网', '国家电网', '高并发', '网关', '架构', 'experience', 'career'],
  },
  {
    key: 'cfo',
    command: '/cfo',
    aliases: ['/projects', '/project', '/works'],
    description: '开源作品 My CFO Agent — 自动入账、可对话与一人一库',
    category: 'profile',
    spinnerVerb: 'Architecting',
    summaryVerb: 'Brewed',
    tip: 'Tip: Expand the Read tool output above to inspect the modules behind each capability',
    commands: [
      {
        id: 'read-cfo',
        tool: 'Read',
        arg: 'projects/my-cfo-agent/README.md',
        result: 'Read 3 core capabilities & live demo',
        detail:
          '01 入账流水线 : iOS 快捷指令直传 → Pillow 预处理 + 可插拔 OCR（RapidOCR / ONNX Runtime / macOS Vision / 阿里云 OCR）→ 单号幂等写 SQLite\n' +
          '02 可对话账本 : bill_store.py + DeepSeek → 注入裁剪后当期汇总与近期流水\n' +
          '03 一人一库   : tenancy.py → 独立 SQLite 账本目录，截图与 OCR 原文物理隔离\n' +
          '04 在线演示   : https://demo.jeanzcfo.cn/（体验码：money｜公测阶段，私信可提供邀请码）',
      },
    ],
    answer:
      '**My CFO Agent** 是我独立设计并开源的私人财务智能体（已获 **100+ GitHub Stars**），现已上线公测。它把记账缩短成一个动作：**支付后点一下 iPhone 快捷指令，截图自动入账并弹通知**。\n\n' +
      '### 功能上它做了三件事：\n\n' +
      '1. **全自动入账流水线**\n' +
      '由 `iOS 快捷指令` 经 `HTTPS` 直传截图，后端经 `Pillow` 预处理后交由可插拔 OCR 层识别（默认基于 `ONNX Runtime` 本机跑 `RapidOCR`，亦支持 `macOS Vision` 与 `阿里云 OCR` 切换），再经规则解析金额/时间/商户、按交易单号幂等写入 `SQLite`，**全程零 Token 成本，重复上传也不会记重**。\n\n' +
      '2. **可对话的账本**\n' +
      '接入 `DeepSeek`，直接问「这个月最大的支出是什么」「最近外卖是不是点多了」，回答基于真实账本数据；服务端只注入裁剪过的当期汇总与近期流水，**既保护隐私又算得准账**。\n\n' +
      '3. **一人一库的私人账本**\n' +
      '每个用户独立一个 `SQLite` 账本目录，截图与 `OCR` 原文物理隔离存放，每笔流水都能回溯原始截图；**备份、迁移、注销都只是操作一个文件夹**。\n\n' +
      '### 在线体验与公测：\n\n' +
      '- **演示地址**：https://demo.jeanzcfo.cn/（体验码：`money`）\n' +
      '- **抢先体验**：目前已在 **公测阶段**，觉得不错、想要抢先体验的朋友，可随时私信我提供邀请码（也可输入 `/contact` 联系我）。',
    link: { label: '查看 My CFO Agent 项目详情与架构拆解', href: '/projects/my-cfo-brain' },
    keywords: ['cfo', '作品', '项目', '开源', '记账', '账单', 'ocr', 'sqlite', 'deepseek', 'project', 'projects', 'demo', '体验码', '公测', '邀请码'],
  },
  {
    key: 'workflow',
    command: '/workflow',
    aliases: ['/agent', '/vibe', '/flywheel'],
    description: '单人 + 多 Agent 协同研发与复用飞轮',
    category: 'profile',
    spinnerVerb: 'Crafting',
    summaryVerb: 'Crafted',
    tip: 'Tip: Press Shift+Tab to cycle Claude Code permission modes in the footer',
    commands: [
      {
        id: 'cat-workflow',
        tool: 'Bash',
        arg: 'cat ~/workflow/agent-flywheel.yaml',
        result: '4 stages loaded',
        detail:
          '01 Contract : 类似 grill-me 对齐需求边界与技术方案，约束上下文再开干\n' +
          '02 Orca     : 拆分独立子任务并行调度，借力 Grok Build / Antigravity / Codex 生态合力\n' +
          '03 Verify   : 独立 Agent 对抗式挑刺审查 + Hook 自动触发单测与构建校验\n' +
          '04 Flywheel : 自动化发布上线后，将套路与排坑经验沉淀为 Skill 与模板',
      },
    ],
    answer:
      '高频用 AI 做研发后，我越来越确信：真正稳的效率不是靠提示词“抽卡”，而是**人守住设计与验收底线，把研发过程拆解为多 Agent 协同的工程流水线**。\n\n' +
      '不管做后端服务、全栈应用还是独立产品，我都按这四步跑：\n\n' +
      '1. **先聊透，定契约**：动手前先用类似 `grill-me` 的思路，对齐需求边界与技术方案，约束好上下文再让 Agent 开干，**把返工消灭在写第一行代码之前**；\n' +
      '2. **吃透生态合力**：用 `Orca` 拆分独立子任务并行推进，锚定各Harness工具背后的生态基因放大优势，比如`Grok Build` 借力 X 的内容生态、`Antigravity` 依托 Google 生态、`Codex` 承接图像生成等环节，**让专业工具各司其职、形成合力**；\n' +
      '3. **对抗验证 + Hook 兜底**：先用独立 Agent 做对抗式审查专挑刺，再靠 `Hook` 在关键改动时自动触发单元测试与构建校验，**用工程确定性管住 AI 的随机性**；\n' +
      '4. **沉淀 Skill，跑成飞轮**：自动化发布上线后，顺手把有效套路和排坑经验封装成 `Skill` 与模板，**沉淀为下个项目的复利资产**。',
    link: { label: '阅读《Vibe Coding 收敛工作流》实战文章', href: '/blog/vibecoding-open-source-website' },
    keywords: [
      'workflow',
      'ai',
      'agent',
      'claude',
      'codex',
      'orca',
      'grok',
      'antigravity',
      'grill-me',
      'hook',
      'skill',
      'vibe',
      '工作流',
      '飞轮',
      '方法论',
      '独立开发',
      '效率',
    ],
  },
  {
    key: 'skills',
    command: '/skills',
    aliases: ['/skill', '/stack', '/tech'],
    description: '技术栈选型雷达 — 分布式底座与现代全栈 AI',
    category: 'profile',
    spinnerVerb: 'Verifying',
    summaryVerb: 'Cogitated',
    tip: 'Tip: Use Up/Down arrow keys in an empty prompt to recall previous commands',
    commands: [
      {
        id: 'read-skills',
        tool: 'Read',
        arg: 'profile/tech-radar.json',
        result: '5 domains · 55 skills',
        detail:
          '[01 微服务与分布式] Java · Spring Boot/Cloud · Spring Cloud Gateway · SOFAStack · Nacos · RocketMQ · Kafka\n' +
          '[02 存储与高并发缓存] MySQL · Oracle · 阿里云 RDS · SQLite · Redis · Caffeine · HBase · Elasticsearch\n' +
          '[03 AI 与智能体工程] Claude Code · Codex CLI · Agy CLI · Grok Build · Cursor · DeepWiki · Obsidian · Notion · Orca · OpenClaw\n' +
          '[04 现代 VibeCoding 全栈] TypeScript · React · T3 / Next.js · Astro · Vite · Tailwind CSS · Node.js · Python\n' +
          '[05 云基建与运维] 阿里云 · 华为云 · Linux · Nginx · Caddy · systemd · Git / rsync · pytest',
      },
    ],
    answer:
      '我的技术选型原则只有一条：**看场景选最称手的兵器，绝不为简历堆砌复杂架构**。\n\n' +
      '- **超大规模企业级链路**：熟稔 `Java`、`Spring Cloud Gateway`、`SOFAStack`、`RocketMQ/Kafka`、`Redis/MySQL`，擅长解决高并发流量洪峰、缓存一致性与跨网安全隔离。\n' +
      '- **AI 智能体与现代全栈**：围绕智能编码助手、代码知识工程（`DeepWiki` / `Obsidian` / `Notion`）与多 Agent 编排搭建研发流，配合 `Java`、`Python`、`T3/Next.js` 等现代全栈，构建端到端安全、模块化和高开发效率的企业级服务。',
    link: { label: '浏览首页交互式技术栈矩阵', href: '/#stack' },
    keywords: ['skills', 'skill', 'stack', 'tech', '技术栈', '技能', 'java', 'python', 't3', 'nextjs', 'next.js', 'react', 'astro', 'spring', 'redis'],
  },
  {
    key: 'contact',
    command: '/contact',
    aliases: ['/hire', '/mail', '/links'],
    description: '合作契合度、联系方式与直接发信弹窗',
    category: 'profile',
    spinnerVerb: 'Connecting',
    summaryVerb: 'Crafted',
    tip: 'Tip: Click the link at the bottom of the answer to open the instant message modal',
    commands: [
      {
        id: 'read-contact',
        tool: 'Read',
        arg: 'profile/contact.md',
        result: 'Status: Open to opportunities',
        detail:
          'Email      : 529831929@qq.com\n' +
          'GitHub     : https://github.com/jeanzxiang-xjz\n' +
          'X (Twitter): https://x.com/JeanzXiang\n' +
          'Base       : 长沙（支持本地团队 / 远程全职 / 核心架构与 AI 落地合作）',
      },
    ],
    answer:
      '我目前处于 **接受新工作机会与技术合作** 的状态（Base 长沙，支持本地或远程）。\n\n' +
      '如果你正在寻找：\n' +
      '1. 经历过 **800 万日活与万级并发实战**、能镇住核心网关与分布式链路的 **资深后端 / 系统架构师**；\n' +
      '2. 能把大模型装进工程护栏、**一个人跑通 AI 产品从 0 到 1 全栈落地** 的实干型开发者；\n\n' +
      '欢迎随时联系我！邮箱：`529831929@qq.com`，或直接点击下方按钮给我发消息。',
    link: { label: '打开快速发信弹窗联系 Jeanz', href: '/#contact' },
    keywords: ['contact', 'hire', '联系', '邮箱', '合作', '招聘', '工作', '机会', '微信', '简历', 'offer'],
  },
  {
    key: 'life',
    command: '/life',
    aliases: ['/hobbies', '/changsha'],
    description: '代码之外 — 湘江夜骑、街头寻味与生活热忱',
    category: 'fun',
    spinnerVerb: 'Breezing',
    summaryVerb: 'Brewed',
    tip: 'Tip: Type `/help` anytime to browse all terminal commands',
    commands: [
      {
        id: 'bash-life',
        tool: 'Bash',
        arg: 'cat ~/life-in-changsha.json',
        result: 'exit 0',
        detail:
          '{\n' +
          '  "city": "长沙 · 湘江畔",\n' +
          '  "hobbies": ["骑车", "阅读", "音乐", "美食", "旅行"],\n' +
          '  "philosophy": "编程是让生活变得更轻盈、更有趣的创造方式"\n' +
          '}',
      },
    ],
    answer:
      '代码之外，我喜欢在傍晚沿着**湘江吹风骑车**，平时看书、听独立音乐，或者去长沙老街巷里找一碗地道好粉。\n\n' +
      '我始终相信 `"Open minds build better Product."` —— 对真实生活保持好奇、把日常里繁琐的小事做成顺手的工具，正是我写代码最大的乐趣。',
    link: { label: '查看更多生活切片与照片', href: '/about' },
    keywords: ['life', 'hobbies', '生活', '爱好', '长沙', '骑车', '阅读', '音乐', '美食', '旅行'],
  },
];

export interface CommandMeta {
  name: string;
  aliases: string[];
  description: string;
  category: 'profile' | 'system' | 'fun';
}

export const ALL_COMMANDS: CommandMeta[] = [
  ...SCRIPTED_REPLIES.map((r) => ({
    name: r.command,
    aliases: r.aliases,
    description: r.description,
    category: r.category,
  })),
  {
    name: '/model',
    aliases: ['/models', '/roles'],
    description: '将三段职业阶段作为 AI 模型查看或切换',
    category: 'fun',
  },
  {
    name: '/help',
    aliases: ['/h', '/?'],
    description: '列出终端支持的全部斜杠命令',
    category: 'system',
  },
  {
    name: '/clear',
    aliases: ['/cls'],
    description: '清空当前终端历史记录',
    category: 'system',
  },
];

/** 计算两个字符串的 Levenshtein 编辑距离，用于命令拼写纠错 */
function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
}

export function suggestClosestCommand(raw: string): string | null {
  const clean = raw.toLowerCase().replace(/^\//, '').trim();
  if (!clean) return null;
  let best: string | null = null;
  let bestScore = Infinity;

  for (const cmd of ALL_COMMANDS) {
    const target = cmd.name.replace(/^\//, '');
    if (target.startsWith(clean)) {
      const diff = target.length - clean.length;
      if (diff < bestScore) {
        bestScore = diff;
        best = cmd.name;
      }
    }
    const dist = levenshtein(clean, target);
    if (dist <= 2 && dist < bestScore) {
      bestScore = dist;
      best = cmd.name;
    }
  }
  return best;
}

export function filterSlashCommands(input: string): CommandMeta[] {
  const q = input.trim().toLowerCase();
  if (!q.startsWith('/')) return [];
  if (q === '/') return ALL_COMMANDS;
  return ALL_COMMANDS.filter(
    (cmd) =>
      cmd.name.startsWith(q) ||
      cmd.aliases.some((a) => a.startsWith(q)) ||
      cmd.description.toLowerCase().includes(q.slice(1)),
  );
}

export function findReplyForInput(input: string): ScriptedReply | null {
  const q = input.trim().toLowerCase();
  if (!q) return null;

  // 1. 精确匹配命令或别名
  for (const reply of SCRIPTED_REPLIES) {
    if (
      reply.command === q ||
      reply.key === q ||
      reply.aliases.includes(q) ||
      reply.aliases.includes(`/${q}`)
    ) {
      return reply;
    }
  }

  // 2. 自然语言关键词匹配
  for (const reply of SCRIPTED_REPLIES) {
    if (reply.keywords.some((kw) => q.includes(kw.toLowerCase()))) {
      return reply;
    }
  }

  return null;
}

/** 终端从上到下的阅读顺序（严格单向无环，杜绝循环推荐） */
export const READING_ORDER = [
  'about',
  'experience',
  'cfo',
  'workflow',
  'skills',
  'contact',
  'life',
] as const;

export type ReadingKey = (typeof READING_ORDER)[number];

const NEXT_STEP_PITCH: Record<ReadingKey, string> = {
  about: '一句话认识我的定位与近况',
  experience: '查看我的职业履历',
  cfo: '拆解开源作品 **My CFO Agent**',
  workflow: '了解我单人 + 多 Agent 协同的 AI 研发流',
  skills: '查看分布式底座与全栈 AI 技术选型雷达',
  contact: '查看合作契合度并直接联系我',
  life: '看看我在长沙的日常切片与生活热忱',
};

const HOOK_CONTEXT: Record<
  ReadingKey,
  {
    maxSuggestions: number;
    immediateLead: string;
    skippedLead: string;
  }
> = {
  about: {
    maxSuggestions: 2,
    immediateLead: '你可以继续输入',
    skippedLead: '你可以继续输入',
  },
  experience: {
    maxSuggestions: 2,
    immediateLead: '想看这些工程底色如何落地到独立 AI 产品？可以继续输入',
    skippedLead: '想继续往下了解我的个人工作方式与技术选型？可以输入',
  },
  cfo: {
    maxSuggestions: 2,
    immediateLead: '好奇一个人如何用 AI 跑通这样完整的项目？可以继续输入',
    skippedLead: '想继续了解背后的工程体系或合作方式？可以输入',
  },
  workflow: {
    maxSuggestions: 2,
    immediateLead: '想看这套工作流背后的完整工具链？可以继续输入',
    skippedLead: '工作流就聊到这里，接下来可以输入',
  },
  skills: {
    maxSuggestions: 1,
    immediateLead: '技术拼图先聊到这里——如果你正在寻找能镇住核心链路的伙伴，可以继续输入',
    skippedLead: '技术拼图先聊到这里——如果还没看过生活侧面，也可以输入',
  },
  contact: {
    maxSuggestions: 1,
    immediateLead: '如果还想看看代码之外的另一面，也可以输入',
    skippedLead: '如果还想看看代码之外的另一面，也可以输入',
  },
  life: {
    maxSuggestions: 0,
    immediateLead: '',
    skippedLead: '',
  },
};

const CUSTOM_FALLBACK_ORDER: ReadingKey[] = [
  'experience',
  'cfo',
  'workflow',
  'skills',
  'contact',
  'about',
  'life',
];

function isReadingKey(key: string): key is ReadingKey {
  return (READING_ORDER as readonly string[]).includes(key);
}

/**
 * 根据当前指令与已读历史，按从上到下的阅读顺序生成下一步引导钩子：
 * 1. 只向阅读顺序下方推荐，保证有向无环（无死循环）
 * 2. 自动跳过用户已敲过的指令，保持提示自然克制
 */
export function buildNextCommandHook(
  currentKey: string,
  visitedKeys: ReadonlySet<string>,
): string | null {
  if (!isReadingKey(currentKey)) return null;

  const ctx = HOOK_CONTEXT[currentKey];
  if (ctx.maxSuggestions <= 0) return null;

  const currentIndex = READING_ORDER.indexOf(currentKey);
  const downstreamUnvisited = READING_ORDER.slice(currentIndex + 1).filter(
    (key) => !visitedKeys.has(key),
  );
  if (downstreamUnvisited.length === 0) return null;

  const picks = downstreamUnvisited.slice(0, ctx.maxSuggestions);
  const immediateNext = READING_ORDER[currentIndex + 1];
  const lead = picks[0] === immediateNext ? ctx.immediateLead : ctx.skippedLead;

  const first = picks[0];
  const firstClause = `${lead} \`/${first}\` ${NEXT_STEP_PITCH[first]}`;
  if (picks.length === 1) {
    return `${firstClause}。`;
  }

  const second = picks[1];
  return `${firstClause}，或输入 \`/${second}\` ${NEXT_STEP_PITCH[second]}。`;
}

/** 为预设回复拼接符合阅读顺序的文案钩子 */
export function buildAnswerWithHook(
  reply: ScriptedReply,
  visitedKeys: ReadonlySet<string>,
): string {
  const hook = buildNextCommandHook(reply.key, visitedKeys);
  return hook ? `${reply.answer}\n\n${hook}` : reply.answer;
}

/** 为自由提问兜底回复生成未读指令建议，避免重复提示已看过的指令 */
export function buildCustomFallbackAnswer(
  query: string,
  visitedKeys: ReadonlySet<string>,
): string {
  const picks = CUSTOM_FALLBACK_ORDER.filter((key) => !visitedKeys.has(key)).slice(0, 2);
  if (picks.length === 0) {
    return `关于 **“${query}”**：我是 Jeanz 的个人主页 Agent。我的主要模块你都已经浏览过啦，欢迎直接点击下方链接向 Jeanz 本人发消息交流！`;
  }
  if (picks.length === 1) {
    const first = picks[0];
    return `关于 **“${query}”**：我是 Jeanz 的个人主页 Agent。你还可以输入 \`/${first}\` ${NEXT_STEP_PITCH[first]}，或者点击下方链接直接向 Jeanz 本人发消息交流！`;
  }
  const [first, second] = picks;
  return `关于 **“${query}”**：我是 Jeanz 的个人主页 Agent。你可以直接输入 \`/${first}\` ${NEXT_STEP_PITCH[first]}、输入 \`/${second}\` ${NEXT_STEP_PITCH[second]}，或者点击下方链接直接向 Jeanz 本人发消息交流！`;
}
