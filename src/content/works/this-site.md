---
title: 个人站点
summary: 你正在看的个人网站。用系统字体排版，页面静态生成，面向国内网络优化。
kind: site
cover: ../../assets/works/jeanz-personal-index.webp
coverAlt: JeanzXiang 个人网站首屏展示图：深色模式下的个人简介、AI Token 消耗热力图与右侧交互式 Claude Code 终端。
repo: https://github.com/jeanzxiang-xjz/jeanz-personal-website
role: 设计与开发
stack: [Astro, React, Tailwind CSS, MDX, TypeScript]
highlights:
  - 页面在构建时生成为静态文件，放在任何服务器或对象存储上都能跑
  - 首页终端进入视口时加载 React，可以切换工作区、提问和查看作品
  - 不依赖在国内不稳定的第三方服务
order: 2
---

## 目标

这个网站要同时服务两类读者：想在三分钟内看清基本面的 HR 与面试官，以及想了解我在做什么、怎么想的同行。所以首页是一张索引，每一块只放精选，细节放在二级页面里。

## 技术选择

- **Astro 输出纯静态文件。** 内容用 Markdown 和 MDX 写，带字段校验；构建产物是一堆 HTML、CSS 和图片，部署就是把目录同步到服务器。
- **交互按需加载。** 首屏的交互式个人简介终端与 AI Token 消耗热力图使用 Astro 的 `client:visible` 按需加载 React；主题切换、导航高亮、能力矩阵探索与联系弹窗均使用原生脚本或 CSS。
- **只用系统字体。** 中文字体文件动辄几 MB，这里直接用设备自带的字体，首屏不等任何字体下载。
- **不依赖境外第三方服务。** 没有外链字体、外链脚本和第三方评论，Token 热力图采用构建期/服务端定时落盘的已清洗静态 JSON，保证在国内网络下稳定打开。

## 细节

- 深色与浅色两套主题，在首次绘制前就确定，不会闪一下。
- 页面之间用视图过渡切换，导航栏保持不动。
- 尊重系统的「减少动效」设置：自动关闭平滑滚动、流光描边与视口模糊渐显过渡。
- 履历页带打印样式，可以直接存成 PDF。
