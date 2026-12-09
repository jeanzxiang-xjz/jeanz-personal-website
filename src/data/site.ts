/**
 * 全站的个人信息都集中在这个文件里。
 * 改文案、联系方式、履历、技能，只需要改这里，不用动组件。
 */

export const site = {
  /** 正式线上域名（构建期亦可通过 SITE_URL 环境变量覆盖） */
  url: 'https://me.jeanzcfo.cn',
  /** 页面上显示的短名字。想用中文真名，直接改这里 */
  name: 'Jeanz',
  cnName: '向竞之',
  handle: 'JeanzXiang',
  /** 浏览器标题与搜索结果里的默认标题、描述（平实克制，聚焦工程实践与创造） */
  title: '向竞之 (JeanzXiang) · 后端架构师｜全栈AI开发者',
  description:
    '你好，我是向竞之（JeanzXiang），常驻长沙的软件工程师与独立开发者。八年后端开发与系统架构经验，现专注于 AI 智能体落地、全栈产品设计与工程实践分享。',
  roles: ['后端架构师', '全栈AI开发者'],
  keywords: [
    '向竞之',
    'JeanzXiang',
    'Jeanz',
    '后端架构师',
    '全栈AI开发者',
    'Java架构师',
    'AI Agent开发',
    '独立开发者',
    'My CFO Agent',
    '微服务治理',
    '高并发架构',
    'Vibe Coding',
    '远程开发者',
  ],
  motto: 'Open minds build better Product.',
  location: '长沙',
  /** 首屏头像旁的状态胶囊。留空字符串则不显示 */
  status: '接受新的工作机会',
  email: '529831929@qq.com',
  /** 自定义表单投递 endpoint（同域反代到本机联系服务并推送飞书机器人；留空时回退 FormSubmit） */
  contactEndpoint: '/api/contact',
  /** 顶栏与首屏简历按钮地址：留空时进入 '/about' 在线履历页（页内提供 '/resume.pdf' 下载）；填 '/resume.pdf' 则直接下载 PDF */
  resumeUrl: '',
  /** 备案号，例如 '湘ICP备2026000000号-1'。备案通过后填写，页脚会自动显示并链接到工信部 */
  icp: '',
  /** 访问统计（自托管 Umami 等）。两项都填了才会加载脚本 */
  analytics: { src: '', websiteId: '' },
  /** 搜索引擎站长平台验证与 IndexNow 主动推送密钥（亦可由构建环境变量注入） */
  verification: {
    google: '',
    bing: '',
    baidu: '',
    indexNowKey: '',
  },
  /** tokens.ci AI Token 消耗热力图数据源（本地静态缓存 + 定时任务异步更新） */
  tokensCi: {
    username: 'jeanzxiang-xjz',
    profileUrl: 'https://tokens.ci/zh-CN/u/jeanzxiang-xjz',
    liveEndpoint: '/token-activity.json',
  },
  socials: [
    { label: 'GitHub', icon: 'github', href: 'https://github.com/jeanzxiang-xjz' },
    { label: 'X', icon: 'x', href: 'https://x.com/JeanzXiang' },
    { label: '小红书', icon: 'xiaohongshu', href: 'https://xhslink.cn/o/9VuBfrJKua1' },
  ],
} as const;

export const nav = [
  { label: '关于', href: '/#about', section: 'about' },
  { label: '履历', href: '/#career', section: 'career' },
  { label: '技术', href: '/#stack', section: 'stack' },
  { label: '作品', href: '/projects', section: 'works' },
  { label: '文章', href: '/blog', section: 'writings' },
  { label: '联系', href: '/#contact', section: 'contact' },
] as const;

/**
 * 履历，由近及远。
 * 采用一句话讲清「在什么岗位上做成了什么成果物、解决了什么问题、达成什么效果」的紧凑写法。
 */
export const experience = [
  {
    org: '独立开发者',
    mark: '独',
    logo: 'indie',
    role: '独立全栈开发',
    domain: 'AI 应用与开源实践',
    achievement: { subject: 'My CFO Agent', result: '100+ GitHub Stars' },
    period: '2026.05–至今',
    duration: '全职独立',
    current: true,
    summary:
      '独立做 AI 应用与开源工具，从想清楚需求、写代码测试到部署上线，一个人协同多 Agent 把项目做出来。',
    summaryHighlights: ['AI 应用与开源工具', '一个人协同多 Agent'],
    points: [
      '独立设计、研发并开源私人财务智能体 **「My CFO Agent」（100+ GitHub Star）**：手机支付后一键截图自动入账、消费归类，并支持用自然语言查账，解决传统记账“靠人手填、难以坚持”的痛点。',
      '构建“原图与结构化明细分离 + 交易单号自动去重”的本地优先账本，**重复上传不记重账、每笔流水可 100% 回溯原图**。',
      '落地“规则优先 + 历史习惯记忆 + 大模型兜底”的分级分类机制，并编排 Claude Code、Codex CLI 等多 Agent 工具，**一个人打通从产品设计、前后端开发到自动化部署的全流程**。',
    ],
    expertise: {
      title: 'AI 智能体落地与全栈独立交付',
      summary: '用多 Agent 研发流放大单人工程产出，让大模型在确定性业务规则约束下稳定解决实际问题。',
      highlights: [
        '成果物驱动：独立完成从 0 到 1 的开源产品交付，兼顾交互体验、数据准确与隐私安全',
        '可控 AI 工程：本地 OCR + 确定性规则兜底 + 裁剪式上下文问答，拒绝模型幻觉与算力浪费',
      ],
      tags: ['Python', 'AI Agent', 'Claude Code', 'React 19', 'SQLite', '本地 OCR', '全栈交付'],
    },
  },
  {
    org: '蚂蚁集团 · 支付宝',
    mark: '蚂',
    logo: 'alipay',
    role: '高级后台开发工程师',
    domain: '数字马力 · 支付宝首页内容供给与商业化',
    achievement: { subject: '首页短视频内容供给', result: '热点小时级自动上线' },
    period: '2023.10–2026.05',
    duration: '约 2 年 8 个月',
    current: false,
    summary:
      '负责支付宝首页内容供给与商业化核心后端系统建设，交付 3 个平台级核心底座，支撑 万级内容流量 平稳供给。',
    summaryHighlights: ['3 个平台级核心底座', '万级内容流量'],
    points: [
      '主导设计支付宝首页短视频 **「商业化卡片投放框架」**：将卡片展示与复杂信息补全异步解耦，支撑**万级并发入口在大促洪峰下 99.99% 稳定可用、毫秒级响应**，沉淀为可复用的广告投递底座。',
      '协同算法、风控与客户端团队搭建 **「热点视频自动推送平台」**：打通热词捕获、视频匹配、合规送审到定向推送的全链路，免除人工排期，让用户**首刷前 10 条即可看到分钟级热点视频**。',
      '建设 **「站外优质内容自助圈选平台」**：把“研发写代码查库”改造为可视化后台，运营勾选条件即可从**亿级视频资产**中一键筛选、导出优质内容与创作者。',
      '制定团队接口规范与质量红线，治理线上性能抖动、完善全链路监控，所负责的三条核心业务线**连续多年零重大故障**。',
    ],
    expertise: {
      title: '万级高并发架构与自动化数据流',
      summary: '在支付宝核心流量入口构建高可用商业化底座，打通跨算法、风控、客户端的自动化内容供给链路。',
      highlights: [
        '高并发解耦：用快慢链路分离与四维配置模型应对大促流量洪峰，沉淀可复用投放框架',
        '业务自动化：将人工排期与研发取数改造为全自动流水线，多年保持零重大线上故障',
      ],
      tags: ['Java', '高并发架构', 'SOFABoot', 'OceanBase', '商业化投放', '数据流水线'],
    },
  },
  {
    org: '国家电网',
    mark: '电',
    logo: 'sgcc',
    role: '架构师 / Java 开发',
    domain: '北京中电普华 · 网上国网 App',
    achievement: { subject: '网上国网 App', result: '800 万日活用户' },
    period: '2018.06–2023.10',
    duration: '5 年 4 个月',
    current: false,
    summary:
      '「网上国网」App（800 万日活）业务中台与技术架构组核心成员，负责微服务治理、企业级网关、跨网安全穿透底座 及 全国电力缴费日峰值保障。',
    summaryHighlights: ['「网上国网」App', '800 万日活', '企业级网关', '跨网安全穿透底座', '全国电力缴费日峰值保障'],
    points: [
      '主导「网上国网」App **企业级网关与内外网安全穿透服务**研发：在电力网络物理隔离与安全合规要求下，稳定支撑 **800 万日活用户**跨网高频访问，**平均响应 200ms 以内**。',
      '作为核心攻关骨干驻场保障全国电力缴费日，解决高并发写入热点与跨省清结算瓶颈，护航覆盖 **22 个省份、单日峰值 97.32 万笔（2.4 亿元）**的民生缴费交易。',
      '统筹核心微服务的信创国产化适配与压测，自研交付 **分布式定时任务调度、内外网安全穿透、标准工程代码库** 三项公共组件，在国网信通全集团推广复用。',
      '建立微服务治理与定期安全加固机制，牵头排查各业务中心架构与性能瓶颈，获评国网信通产业集团 **「五四青年模范」**。',
    ],
    expertise: {
      title: '金融级高可靠底座与集团级架构治理',
      summary: '在超大规模民生交易系统中打磨网关性能、跨网安全合规与公共技术底座沉淀能力。',
      highlights: [
        '大规模核心底座：800 万日活网关架构、跨网强隔离安全通信与亿级资金清结算保障',
        '平台化沉淀：将通用能力抽象为低耦合组件与标准工程库，获评集团「五四青年模范」',
      ],
      tags: ['系统架构', '微服务网关', 'Spring Cloud', 'RocketMQ / Kafka', 'Redis', '信创国产化'],
    },
  },
] as const;

/**
 * 能力与技术栈矩阵：按五个互不耦合的正交维度分组，配合品牌图标做高密度展示。
 * 首页和简历共享条目、图标与分组。key 用于导航，capability 指向上方能力卡片。
 */
const skillDomains = [
  {
    id: '01',
    key: 'distributed',
    capability: 'distributed',
    title: '微服务与分布式治理',
    subtitle: 'Java 企业级底座 · 金融级分布式架构',
    sections: [
      {
        label: '微服务框架',
        items: [
          { name: 'Java', icon: 'java' },
          { name: 'Spring Boot', icon: 'spring' },
          { name: 'Spring Cloud', icon: 'spring' },
          { name: 'Spring WebFlux', icon: 'spring' },
          { name: 'SOFAStack', icon: 'arch' },
        ],
      },
      {
        label: '网关与服务发现',
        items: [
          { name: 'Spring Cloud Gateway', icon: 'gateway' },
          { name: 'Zuul', icon: 'gateway' },
          { name: 'Eureka', icon: 'nacos' },
          { name: 'ZooKeeper', icon: 'arch' },
          { name: 'Nacos', icon: 'nacos' },
        ],
      },
      {
        label: '消息中间件',
        items: [
          { name: 'RocketMQ', icon: 'rocketmq' },
          { name: 'Kafka', icon: 'kafka' },
        ],
      },
      {
        label: '构建与依赖管理',
        items: [
          { name: 'Maven', icon: 'maven' },
        ],
      },
    ],
  },
  {
    id: '02',
    key: 'data',
    capability: 'distributed',
    title: '数据存储、缓存与检索',
    subtitle: '关系型存储 · 数据访问与连接池 · 缓存与检索',
    sections: [
      {
        label: '关系型数据库',
        items: [
          { name: 'MySQL', icon: 'mysql' },
          { name: 'Oracle', icon: 'oracle' },
          { name: '阿里云 RDS', icon: 'cloud' },
          { name: 'SQLite', icon: 'sqlite' },
        ],
      },
      {
        label: '数据连接与访问',
        items: [
          { name: 'MyBatis', icon: 'mybatis' },
          { name: 'Druid', icon: 'pool' },
          { name: 'HikariCP', icon: 'pool' },
        ],
      },
      {
        label: '多级缓存',
        items: [
          { name: 'Caffeine Cache', icon: 'caffeine' },
          { name: 'Redis', icon: 'redis' },
        ],
      },
      {
        label: '非关系型数据库',
        items: [
          { name: 'HBase', icon: 'hbase' },
          { name: 'Elasticsearch', icon: 'elasticsearch' },
        ],
      },
    ],
  },
  {
    id: '03',
    key: 'ai',
    capability: 'ai',
    title: 'AI 应用与智能体工程',
    subtitle: '常用编码工具 · 知识工程 · 多 Agent 协同',
    sections: [
      {
        label: '常用编码工具',
        items: [
          { name: 'Claude Code', icon: 'claude' },
          { name: 'Codex CLI', icon: 'openai' },
          { name: 'Agy CLI', icon: 'antigravity' },
          { name: 'Grok Build', icon: 'xai' },
          { name: 'Cursor', icon: 'cursor' },
        ],
      },
      {
        label: '代码知识工程',
        items: [
          { name: 'DeepWiki', icon: 'book' },
          { name: 'Obsidian', icon: 'obsidian' },
          { name: 'Notion', icon: 'notion' },
        ],
      },
      {
        label: '智能体编排',
        items: [
          { name: 'OpenClaw', icon: 'openclaw' },
          { name: 'Orca', icon: 'orca' },
          { name: 'Grokbot', icon: 'grokbot' },
        ],
      },
    ],
  },
  {
    id: '04',
    key: 'web',
    capability: 'web',
    title: '现代 VibeCoding 全栈',
    subtitle: '前端渲染 · 轻量服务端',
    sections: [
      {
        label: '界面语言与样式',
        items: [
          { name: 'HTML', icon: 'html' },
          { name: 'JavaScript', icon: 'javascript' },
          { name: 'TypeScript', icon: 'typescript' },
          { name: 'Tailwind CSS', icon: 'tailwind' },
        ],
      },
      {
        label: '渲染与构建',
        items: [
          { name: 'React', icon: 'react' },
          { name: 'Next.js', icon: 'nextjs' },
          { name: 'Astro', icon: 'astro' },
          { name: 'Vite', icon: 'vite' },
        ],
      },
      {
        label: '服务端运行',
        items: [
          { name: 'Node.js', icon: 'nodejs' },
          { name: 'Python', icon: 'python' },
        ],
      },
    ],
  },
  {
    id: '05',
    key: 'infrastructure',
    capability: 'infrastructure',
    title: '云基建与运维',
    subtitle: '多云平台 · 自托管 · 工程运维',
    sections: [
      {
        label: '云基础设施',
        items: [
          { name: '阿里云', icon: 'aliyun' },
          { name: '华为云', icon: 'cloud' },
        ],
      },
      {
        label: '接入与反向代理',
        items: [
          { name: 'Nginx', icon: 'nginx' },
          { name: 'Caddy', icon: 'caddy' },
        ],
      },
      {
        label: '系统与发布',
        items: [
          { name: 'Linux', icon: 'linux' },
          { name: 'systemd', icon: 'shell' },
          { name: 'Shell / Bash', icon: 'shell' },
          { name: 'Git / rsync', icon: 'git' },
        ],
      },
      {
        label: '工程与测试工具',
        items: [
          { name: 'pnpm', icon: 'pnpm' },
          { name: 'pytest', icon: 'test' },
        ],
      },
    ],
  },
] as const;

export type CapabilityId = (typeof skillDomains)[number]['capability'];
type SkillCategory = (typeof skillDomains)[number]['key'];
type SkillItem = (typeof skillDomains)[number]['sections'][number]['items'][number];
export const defaultSkillCategory: SkillCategory = 'distributed';

// 简历和概览使用扁平清单，分类浏览保留技术职责分组。
export const skillGroups = skillDomains.map((domain) => ({
  ...domain,
  items: domain.sections.flatMap<SkillItem>((section) => section.items),
}));
