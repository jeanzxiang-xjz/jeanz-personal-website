import fs from 'node:fs/promises';
import path from 'node:path';
import sharp, { type OverlayOptions } from 'sharp';
import { site } from '../data/site';

export interface OgCardSpec {
  eyebrow: string;
  title: string;
  description: string;
  badges: readonly string[];
  metaRight?: string;
}

const escapeXml = (raw: string): string =>
  raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

function charVisualWidth(ch: string): number {
  const code = ch.codePointAt(0) ?? 0;
  if (code <= 0x20) return 0.34;
  if (/[A-ZMW@#%&]/.test(ch)) return 0.66;
  if (code < 0x0250) return 0.54;
  // CJK 标点与全角字符
  return 1.0;
}

/** 按视觉宽度对中英混排标题/摘要做自然断行，避免 SVG 文本越界 */
function wrapByVisualWidth(text: string, maxUnits: number, maxLines: number): string[] {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (!normalized) return [];

  const tokens = normalized.match(/[A-Za-z0-9_./+-]+|\s+|./gu) ?? [];
  const lines: string[] = [];
  let current = '';
  let width = 0;

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (!current && /^\s+$/.test(token)) continue;
    const tokenWidth = [...token].reduce((acc, ch) => acc + charVisualWidth(ch), 0);

    if (width + tokenWidth <= maxUnits || !current) {
      current += token;
      width += tokenWidth;
      continue;
    }

    // 避免中文标点落在行首
    if (/^[，。、；：！？）》」】]/.test(token)) {
      current += token;
      lines.push(current.trim());
      current = '';
      width = 0;
    } else {
      lines.push(current.trim());
      current = /^\s+$/.test(token) ? '' : token;
      width = /^\s+$/.test(token) ? 0 : tokenWidth;
    }

    if (lines.length === maxLines) {
      const hasRemaining = Boolean(current) || i < tokens.length - 1;
      if (hasRemaining) {
        lines[maxLines - 1] = `${lines[maxLines - 1].replace(/[，。、；：.\s]+$/, '')}…`;
      }
      return lines;
    }
  }

  if (current.trim()) {
    lines.push(current.trim());
  }

  return lines.slice(0, maxLines);
}

let cachedAvatarBuffer: Buffer | null = null;

async function getCircularAvatarPng(): Promise<Buffer | null> {
  if (cachedAvatarBuffer) return cachedAvatarBuffer;
  try {
    const avatarPath = path.resolve(process.cwd(), 'src/assets/avatar.jpg');
    await fs.access(avatarPath);
    const size = 60;
    const maskSvg = Buffer.from(
      `<svg width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg"><circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}" fill="#fff"/></svg>`,
    );
    cachedAvatarBuffer = await sharp(avatarPath)
      .resize(size, size, { fit: 'cover' })
      .composite([{ input: maskSvg, blend: 'dest-in' }])
      .png()
      .toBuffer();
    return cachedAvatarBuffer;
  } catch {
    return null;
  }
}

/**
 * 构建期使用 sharp 渲染 1200×630 品牌一致的深邃曜石 + 琉璃琥珀 OG 分享卡片
 */
export async function renderOgCardPng(spec: OgCardSpec): Promise<Buffer> {
  const hostLabel = new URL(site.url).host;
  const isShortTitle = [...spec.title].reduce((s, c) => s + charVisualWidth(c), 0) <= 15;
  const titleFontSize = isShortTitle ? 54 : 44;
  const titleMaxUnits = isShortTitle ? 17 : 22.6;
  const titleLines = wrapByVisualWidth(spec.title, titleMaxUnits, 2);
  const descLines = wrapByVisualWidth(spec.description, 43.8, 2);

  const fontSans =
    "'PingFang SC', 'Hiragino Sans GB', 'HarmonyOS Sans SC', 'Noto Sans CJK SC', 'Source Han Sans SC', 'Microsoft YaHei', -apple-system, BlinkMacSystemFont, sans-serif";
  const fontMono =
    "'JetBrains Mono', 'SF Mono', Menlo, Monaco, Consolas, 'PingFang SC', monospace";

  const titleStartY = titleLines.length === 1 ? 268 : 244;
  const titleLineStep = isShortTitle ? 68 : 60;
  const descStartY = titleStartY + titleLines.length * titleLineStep + 14;

  // 计算底部胶囊标签坐标
  let badgeX = 88;
  const badgeNodes: string[] = [];
  for (const rawBadge of spec.badges.slice(0, 5)) {
    const label = rawBadge.trim();
    if (!label) continue;
    const textUnits = [...label].reduce((s, c) => s + charVisualWidth(c), 0);
    const pillWidth = Math.round(textUnits * 17 + 30);
    if (badgeX + pillWidth > 860) break;
    badgeNodes.push(`
      <g transform="translate(${badgeX}, 504)">
        <rect x="0" y="0" width="${pillWidth}" height="36" rx="10" fill="#1a1a20" stroke="#ffffff" stroke-opacity="0.10" />
        <text x="${Math.round(pillWidth / 2)}" y="23.5" text-anchor="middle" fill="#d4d3cd" font-family="${fontSans}" font-size="16" font-weight="500">${escapeXml(label)}</text>
      </g>
    `);
    badgeX += pillWidth + 10;
  }

  const svg = `
<svg width="1200" height="630" viewBox="0 0 1200 630" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <radialGradient id="topGlow" cx="22%" cy="0%" r="68%">
      <stop offset="0%" stop-color="#f97316" stop-opacity="0.22" />
      <stop offset="55%" stop-color="#f59e0b" stop-opacity="0.06" />
      <stop offset="100%" stop-color="#0d0d0f" stop-opacity="0" />
    </radialGradient>
    <radialGradient id="cornerGlow" cx="92%" cy="95%" r="50%">
      <stop offset="0%" stop-color="#fb923c" stop-opacity="0.14" />
      <stop offset="100%" stop-color="#0d0d0f" stop-opacity="0" />
    </radialGradient>
    <linearGradient id="amberAccent" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#fb923c" />
      <stop offset="100%" stop-color="#f97316" />
    </linearGradient>
    <pattern id="dotGrid" width="24" height="24" patternUnits="userSpaceOnUse">
      <circle cx="2" cy="2" r="1" fill="#ffffff" fill-opacity="0.065" />
    </pattern>
  </defs>

  <!-- 外层曜石底色 -->
  <rect width="1200" height="630" fill="#09090b" />
  <rect width="1200" height="630" fill="url(#cornerGlow)" />

  <!-- 内层工程面板 -->
  <rect x="36" y="36" width="1128" height="558" rx="28" fill="#111115" stroke="#ffffff" stroke-opacity="0.10" stroke-width="1.5" />
  <rect x="36" y="36" width="1128" height="558" rx="28" fill="url(#dotGrid)" />
  <rect x="36" y="36" width="1128" height="558" rx="28" fill="url(#topGlow)" />

  <!-- 顶部琥珀高光细线 -->
  <rect x="88" y="36" width="180" height="2" fill="url(#amberAccent)" opacity="0.85" />

  <!-- 头像外环占位与在线状态点 -->
  <circle cx="118" cy="116" r="32" fill="#1c1c22" stroke="#ffffff" stroke-opacity="0.16" stroke-width="1.5" />

  <!-- 品牌铭牌胶囊 -->
  <g transform="translate(166, 88)">
    <rect x="0" y="0" width="236" height="36" rx="18" fill="#1a1715" stroke="#f97316" stroke-opacity="0.45" stroke-width="1.2" />
    <rect x="15" y="13" width="9" height="9" rx="2.5" fill="#f97316" />
    <text x="33" y="24" fill="#f4f4f2" font-family="${fontSans}" font-size="17" font-weight="600">${escapeXml(site.handle)}</text>
    <text x="142" y="24" fill="#a8a7a0" font-family="${fontSans}" font-size="16" font-weight="500">/ ${escapeXml(site.cnName)}</text>
  </g>

  <!-- 副标题：角色与工程信条 -->
  <text x="168" y="146" fill="#9a9992" font-family="${fontSans}" font-size="15" font-weight="400">${escapeXml(site.roles.join(' · '))}  ·  ${escapeXml(site.motto)}</text>

  <!-- 右上角栏目铭牌 -->
  <g transform="translate(850, 90)">
    <rect x="0" y="0" width="262" height="34" rx="10" fill="#18181d" stroke="#ffffff" stroke-opacity="0.10" />
    <text x="131" y="22.5" text-anchor="middle" fill="#fb923c" font-family="${fontMono}" font-size="14" font-weight="600" letter-spacing="0.6">${escapeXml(spec.eyebrow)}</text>
  </g>

  <!-- 主标题 -->
  ${titleLines
    .map(
      (line, idx) =>
        `<text x="88" y="${titleStartY + idx * titleLineStep}" fill="#f5f5f3" font-family="${fontSans}" font-size="${titleFontSize}" font-weight="700" letter-spacing="-0.5">${escapeXml(line)}</text>`,
    )
    .join('\n  ')}

  <!-- 摘要 -->
  ${descLines
    .map(
      (line, idx) =>
        `<text x="88" y="${descStartY + idx * 35}" fill="#a5a49d" font-family="${fontSans}" font-size="22.5" font-weight="400">${escapeXml(line)}</text>`,
    )
    .join('\n  ')}

  <!-- 底部分隔线 -->
  <line x1="88" y1="478" x2="1112" y2="478" stroke="#ffffff" stroke-opacity="0.08" stroke-width="1" />

  <!-- 底部标签组 -->
  ${badgeNodes.join('\n')}

  <!-- 右下角站点域名与附加元信息 -->
  <text x="1112" y="528" text-anchor="end" fill="#fb923c" font-family="${fontMono}" font-size="18" font-weight="600">${escapeXml(spec.metaRight ? `${spec.metaRight} · ${hostLabel}` : hostLabel)}</text>
</svg>`.trim();

  const avatarPng = await getCircularAvatarPng();
  const statusDotSvg = Buffer.from(
    '<svg width="18" height="18" xmlns="http://www.w3.org/2000/svg"><circle cx="9" cy="9" r="7.5" fill="#34d399" stroke="#111115" stroke-width="3"/></svg>',
  );

  const composites: OverlayOptions[] = [];
  if (avatarPng) {
    composites.push({ input: avatarPng, left: 88, top: 86 });
  }
  composites.push({ input: statusDotSvg, left: 133, top: 131 });

  return sharp(Buffer.from(svg)).composite(composites).png({ compressionLevel: 9 }).toBuffer();
}
