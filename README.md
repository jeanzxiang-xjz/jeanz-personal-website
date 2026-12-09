# Jeanz 的个人网站

向竞之（JeanzXiang）的个人主页与技术博客：首页、完整履历、代表作品、工程文章与 RSS。前端基于 Astro 静态生成（产物为纯静态 `dist/` 目录），服务端配套极简零依赖的飞书联系推送脚本，可直接托管在云服务器 Nginx / Caddy 上。

## 本地开发与构建

环境要求：Node.js `>= 22.23.4`、`pnpm`（本地联调联系表单时需 Python `>= 3.8`）。

```bash
pnpm install       # 安装依赖
pnpm dev           # 本地开发，默认 http://localhost:4321
pnpm contact:dev   # 可选：启动本地联系表单飞书推送服务（127.0.0.1:8787）
pnpm check         # Astro 与 TypeScript 全量类型检查
pnpm sync:tokens   # 可选：手动从 tokens.ci 拉取并清洗最新 Token 热力图快照
pnpm build         # 类型检查 + 静态构建到 dist/
pnpm preview       # 本地预览生产构建产物
```

如需本地联调飞书联系卡片或拉取最新 `tokens.ci` 数据，复制环境变量模板并填入对应配置（不配置时离线开发和静态构建均正常可用）：

```bash
cp .env.example .env
```

## 日常改内容

日常更新文案、履历、作品和文章只需修改以下位置，无需改动组件代码：

| 想改什么 | 改哪里 |
| :--- | :--- |
| 名字、定位、联系方式、求职状态、备案号 | `src/data/site.ts` 中的 `site` |
| 工作经历、五维技术栈矩阵 | `src/data/site.ts` 中的 `experience` 与 `skillDomains` |
| 架构治理实践与图表配置 | `src/data/governance.ts` |
| 首屏交互终端的预设命令与回复 | `src/data/terminalProfile.ts` |
| 新增或修改作品 | `src/content/works/` 下一个 `.md` / `.mdx` 文件对应一个作品 |
| 写技术文章 | `src/content/posts/` 下一个 `.md` / `.mdx` 文件对应一篇文章 |
| 头像与生活照 | 替换 `src/assets/` 下的 `avatar.jpg`、`about-1.jpg`、`about-2.jpg` |
| 简历 PDF | 替换 `public/resume.pdf`（`/about` 页提供下载；若填 `site.resumeUrl` 则顶栏直连 PDF） |
| 社交分享预览图 | 替换 `public/og.png`（建议尺寸 `1200×630`） |

### 写一篇文章

在 `src/content/posts/` 下新建 `.md` 或 `.mdx` 文件，文件名即路由地址 `/blog/<文件名>`：

```markdown
---
title: 文章标题
description: 一句话摘要
pubDate: 2026-12-01
tags: [架构, AI]
---

正文从这里开始。
```

- 设置 `draft: true` 的草稿仅在 `pnpm dev` 下可见，生产构建自动跳过。
- 当没有已发布文章时，首页会自动隐藏「文章」区块。

### 加一个作品

在 `src/content/works/` 下新建文件，Schema 定义见 `src/content.config.ts`。`order` 越小排序越靠前；`cover` 使用指向 `src/assets/works/` 的相对路径，未配置封面时自动生成主题渐变底。需要在正文中嵌入交互或架构图组件时使用 `.mdx`（参考 `my-cfo-brain.mdx`）。

## 目录结构

```text
src/
  assets/                        头像、作品封面、文章配图与动画帧资源（构建期压缩优化）
  components/                    页面区块、MDX 内嵌组件与首屏 React 交互岛
  content/
    works/                       作品条目（Markdown / MDX）
    posts/                       博客文章（Markdown / MDX）
  content.config.ts              作品与文章的字段校验定义
  data/                          全站个人信息、技术栈、终端配置与 Token 兜底快照
  layouts/Base.astro             公共布局：SEO/GEO 元信息、JSON-LD 注入、导航、页脚、防闪主题切换
  lib/                           内容读取、SEO 知识图谱、GEO 语料编译、sharp 动态 OG 图与交互脚本
  pages/                         路由：/、/about、/projects、/blog、/llms.txt、/llms-full.txt、/og/*.png、/rss.xml、/robots.txt
  styles/global.css              双主题设计变量、基础排版与正文样式
public/                          原样输出的静态资源：favicon.svg、og.png、resume.pdf
deploy/
  nginx.conf / Caddyfile         云服务器 Web 静态托管与 /api/contact 反代配置示例
  contact-server.py              零依赖 Python 联系表单服务（限流 + JSONL 落盘 + 飞书推送）
  contact.env.example            服务端联系服务环境变量模板
  jeanz-contact.service          systemd 守护进程单元配置
scripts/
  deploy.sh                      一键同步 Token 快照、构建、推送 IndexNow 并 rsync 发布到 ECS
  dev-contact-plugin.mjs         本地 pnpm dev 内置的 /api/contact 联调中间件
  ping-indexnow.mjs              零依赖 IndexNow 主动索引推送脚本（Bing / ChatGPT Search）
  sync-token-activity.mjs        零依赖的 tokens.ci 数据拉取与脱敏落盘脚本
```

## 技术选型与架构说明

- **Astro 7 纯静态输出**：所有页面在构建期生成静态 HTML，字段经 `astro:content` 强校验。
- **Tailwind CSS 4 双主题系统**：色彩语义变量集中在 `src/styles/global.css`，在首次绘制前锁定深浅色主题，切换无闪烁。
- **按需水合交互岛**：仅首屏交互终端（`IntroTerminal.tsx`）与 AI Token 消耗热力图（`TokenActivity.tsx`，配合 `animejs` 做高帧率数值过渡）通过 `client:visible` 按需加载 React 19；其余页面与交互均为零框架原生脚本。
- **读写分离的 Token 热力图**：`sync-token-activity.mjs` 拉取上游数据后立即剔除 `cost` / `totalCost` 等金额字段并原子落盘为静态 JSON，既将 `TOKENS_CI_READ_TOKEN` 严格隔离在服务端/构建侧，又让线上页面以毫秒级读取同域静态文件。
- **自托管飞书联系通道**：站内联系弹窗通过同域 `/api/contact` 反代至本机 Python 标准库服务，具备蜜罐防刷、双层滑动窗口限流、本地 JSONL 防丢账本与飞书卡片推送，提交异常时自动降级为预填系统邮件。
- **面向国内网络优化**：只调用系统原生中英文字体，不加载任何第三方字体、外链脚本或境外运行时接口；支持 Astro `ClientRouter` 视图过渡、系统「减少动效」偏好与 `/about` 履历页专用打印样式。
- **全自动 SEO & GEO（生成式引擎优化）基建**：构建期从单一数据源自动编译全站 `Schema.org (JSON-LD)` 个人实体知识图谱（`Person` / `ProfilePage` / `SoftwareSourceCode` / `TechArticle` / `FAQPage`）、符合 `llmstxt.org` 规范的 `/llms.txt` 与 `/llms-full.txt` 单文件全景档案、基于 `sharp` 渲染的文章与作品专属 `1200×630` OG 分享卡片、全文 RSS 以及 `IndexNow` 发布即推送能力。

## 部署到云服务器（ECS + Nginx / Caddy）

### 1. 部署“联系我”飞书推送服务（首次）

在 ECS 服务器上安装并启动 `systemd` 守护服务（仅监听本机 `127.0.0.1:8787`，完整架构设计与运维手册见 [`deploy/CONTACT.md`](deploy/CONTACT.md)）：

```bash
sudo mkdir -p /opt/jeanz-contact
sudo cp deploy/contact-server.py /opt/jeanz-contact/contact-server.py
sudo cp deploy/contact.env.example /etc/jeanz-contact.env && sudo chmod 600 /etc/jeanz-contact.env
sudo vim /etc/jeanz-contact.env   # 填入真实的 FEISHU_WEBHOOK_URL 与 CONTACT_ALLOWED_ORIGINS
sudo cp deploy/jeanz-contact.service /etc/systemd/system/jeanz-contact.service
sudo systemctl daemon-reload && sudo systemctl enable --now jeanz-contact
```

### 2. 配置 Web 服务器

参考 `deploy/nginx.conf` 或 `deploy/Caddyfile`，将其中的 `your-domain.com`（及 Nginx 的 SSL 证书路径）替换为正式域名后重载服务。站点默认托管目录为 `/var/www/jeanz-site`。

### 3. 一键构建并发布

在本机配置好 SSH 免密登录后执行：

```bash
SITE_URL=https://me.jeanzcfo.cn DEPLOY_HOST=root@服务器IP ./scripts/deploy.sh
```

如需在每次发布后自动通知 Bing / ChatGPT Search 秒级抓取更新，可在环境变量中附加 `INDEXNOW_KEY=你的8至128位随机字母数字密钥`（脚本会在 `rsync` 前自动生成验证文件并在同步完成后主动推送全站 URL）。

脚本会依次尝试刷新最新 Token 快照、以正式 `SITE_URL` 执行类型检查与静态构建（确保 sitemap、RSS 与 canonical 链接准确），并通过 `rsync` 增量同步 `dist/` 到服务器。

### 4. （可选）服务端定时更新 Token 热力图

如果希望不重新构建整站也能让线上热力图自动保持最新，可将零依赖脚本 `scripts/sync-token-activity.mjs` 放到服务器的非 Web 目录（如 `/usr/local/bin/sync-token-activity.mjs`），并在服务器上配置 `crontab`（需要服务器安装 Node.js 22+）：

```cron
*/30 * * * * TOKENS_CI_READ_TOKEN=你的只读Token /usr/bin/node /usr/local/bin/sync-token-activity.mjs /var/www/jeanz-site/token-activity.json >/dev/null 2>&1
```

### 5. 备案号与访问统计

- **ICP 备案**：备案通过后在 `src/data/site.ts` 的 `site.icp` 填入备案号，页脚会自动展示并链接至工信部备案查询页。
- **访问统计**：如需接入自托管 Umami 等统计服务，在 `src/data/site.ts` 的 `site.analytics` 中填入 `src` 与 `websiteId` 即可；留空则不加载任何统计脚本。
