#!/usr/bin/env node
/**
 * 定时/手动同步 tokens.ci 个人数据到本地静态 JSON（读写分离的「写」端）。
 *
 * 特点：
 * - 零第三方依赖，Node 22+ 原生运行，可直接丢到服务器配 crontab
 * - 拉取后立即清洗，彻底剔除 cost/totalCost 等金额字段
 * - 对比本地已有文件：无更新直接跳过；有更新采用 .tmp + rename 原子覆盖
 *
 * 用法：
 *   node scripts/sync-token-activity.mjs [输出路径]
 *   默认输出到 <项目根目录>/public/token-activity.json
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const USERNAME = process.env.TOKENS_CI_USERNAME || 'jeanzxiang-xjz';
const PROFILE_URL = process.env.TOKENS_CI_PROFILE_URL || `https://tokens.ci/zh-CN/u/${USERNAME}`;
const OUTPUT_PATH = path.resolve(process.argv[2] || path.join(ROOT, 'public/token-activity.json'));

/** 从本地 .env 读取指定环境变量（仅在 process.env 未设置时兜底，零依赖） */
function readEnvToken() {
  if (process.env.TOKENS_CI_READ_TOKEN) return process.env.TOKENS_CI_READ_TOKEN.trim();
  const envFile = path.join(ROOT, '.env');
  if (!fs.existsSync(envFile)) return '';
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    if (key === 'TOKENS_CI_READ_TOKEN') {
      return trimmed.slice(eq + 1).trim().replace(/^['"]|['"]$/g, '');
    }
  }
  return '';
}

const CLIENT_DISPLAY_NAMES = {
  claude: 'Claude',
  codex: 'Codex',
  'antigravity-cli': 'Antigravity',
  antigravity: 'Antigravity',
  grok: 'Grok',
  cursor: 'Cursor',
  gemini: 'Gemini',
  opencode: 'OpenCode',
  pi: 'Pi',
  zcode: 'ZCode',
};

const formatClientName = (id) => {
  const key = id.trim().toLowerCase();
  if (CLIENT_DISPLAY_NAMES[key]) return CLIENT_DISPLAY_NAMES[key];
  return id
    .split(/[-_]+/)
    .filter(Boolean)
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join(' ');
};

const toSafeNumber = (v) => {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

const normalizeBreakdown = (raw) => ({
  input: toSafeNumber(raw?.input),
  output: toSafeNumber(raw?.output),
  cacheRead: toSafeNumber(raw?.cacheRead),
  cacheWrite: toSafeNumber(raw?.cacheWrite),
  reasoning: toSafeNumber(raw?.reasoning),
});

const sumBreakdown = (b) => b.input + b.output + b.cacheRead + b.cacheWrite + b.reasoning;

const addIsoDays = (iso, delta) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + delta)).toISOString().slice(0, 10);
};

const diffIsoDays = (a, b) => {
  const [ay, am, ad] = a.split('-').map(Number);
  const [by, bm, bd] = b.split('-').map(Number);
  return Math.round((Date.UTC(by, (bm || 1) - 1, bd || 1) - Date.UTC(ay, (am || 1) - 1, ad || 1)) / 86_400_000);
};

function computeStreaks(activeDates, referenceEndDate) {
  const sorted = [...new Set(activeDates)].sort();
  if (sorted.length === 0) return { longestStreak: 0, currentStreak: 0 };

  let longest = 1;
  let running = 1;
  for (let i = 1; i < sorted.length; i++) {
    if (diffIsoDays(sorted[i - 1], sorted[i]) === 1) {
      running += 1;
      if (running > longest) longest = running;
    } else {
      running = 1;
    }
  }

  const activeSet = new Set(sorted);
  const yesterday = addIsoDays(referenceEndDate, -1);
  let probe = activeSet.has(referenceEndDate)
    ? referenceEndDate
    : activeSet.has(yesterday)
      ? yesterday
      : null;

  let current = 0;
  while (probe && activeSet.has(probe)) {
    current += 1;
    probe = addIsoDays(probe, -1);
  }
  return { longestStreak: longest, currentStreak: current };
}

function normalizeTokensCiResponse(raw) {
  if (!raw || !Array.isArray(raw.contributions)) return null;

  const todayIso = new Date().toISOString().slice(0, 10);
  const chartEnd = raw.chartRange?.end || todayIso;
  const chartStart = raw.chartRange?.start || addIsoDays(chartEnd, -365);

  const clientTotals = new Map();
  const days = [];
  let totalMessages = 0;

  for (const item of raw.contributions) {
    if (!item?.date) continue;
    const dayClients = [];
    let dayMessages = 0;

    for (const c of item.clients ?? []) {
      if (!c?.client) continue;
      const breakdown = normalizeBreakdown(c.tokens);
      const clientModels = Object.entries(c.models ?? {})
        .map(([model, stats]) => ({
          model,
          tokens: toSafeNumber(stats?.tokens),
          messages: toSafeNumber(stats?.messages),
        }))
        .filter((m) => m.tokens > 0 && m.model !== '<synthetic>')
        .sort((a, b) => b.tokens - a.tokens);

      const clientTokenSum = sumBreakdown(breakdown) || clientModels.reduce((acc, m) => acc + m.tokens, 0);
      const clientMsgSum = toSafeNumber(c.messages) || clientModels.reduce((acc, m) => acc + m.messages, 0);
      if (clientTokenSum <= 0) continue;

      dayMessages += clientMsgSum;
      dayClients.push({
        client: c.client,
        tokens: clientTokenSum,
        messages: clientMsgSum,
        breakdown,
        models: clientModels.slice(0, 6),
      });

      const prev = clientTotals.get(c.client) ?? { tokens: 0, activeDays: 0 };
      prev.tokens += clientTokenSum;
      prev.activeDays += 1;
      clientTotals.set(c.client, prev);
    }

    dayClients.sort((a, b) => b.tokens - a.tokens);
    const dayTokens = toSafeNumber(item.totals?.tokens);
    const dayBreakdown = normalizeBreakdown(item.tokenBreakdown);
    const finalMessages = dayMessages || toSafeNumber(item.totals?.messages);
    totalMessages += finalMessages;

    if (dayTokens > 0) {
      days.push({
        date: item.date,
        tokens: dayTokens,
        messages: finalMessages,
        breakdown: dayBreakdown,
        clients: dayClients,
      });
    }
  }

  days.sort((a, b) => a.date.localeCompare(b.date));

  const breakdown = {
    input: toSafeNumber(raw.stats?.inputTokens),
    output: toSafeNumber(raw.stats?.outputTokens),
    cacheRead: toSafeNumber(raw.stats?.cacheReadTokens),
    cacheWrite: toSafeNumber(raw.stats?.cacheWriteTokens),
    reasoning: toSafeNumber(raw.stats?.reasoningTokens),
  };

  const totalTokens = toSafeNumber(raw.stats?.totalTokens) || days.reduce((sum, d) => sum + d.tokens, 0);
  const cacheDenominator = breakdown.input + breakdown.cacheRead + breakdown.cacheWrite;
  const cacheHitRate = cacheDenominator > 0 ? Math.round((breakdown.cacheRead / cacheDenominator) * 1000) / 10 : 0;

  const { longestStreak, currentStreak } = computeStreaks(days.map((d) => d.date), chartEnd);

  let peakDay = null;
  for (const d of days) {
    if (!peakDay || d.tokens > peakDay.tokens) peakDay = { date: d.date, tokens: d.tokens };
  }

  const cleanModels = (raw.modelUsage ?? [])
    .map((m) => ({ model: String(m.model ?? '').trim(), tokens: toSafeNumber(m.tokens) }))
    .filter((m) => m.model && m.model !== 'unknown' && m.model !== '<synthetic>' && m.tokens > 0)
    .sort((a, b) => b.tokens - a.tokens);

  const modelTokenTotal = cleanModels.reduce((acc, m) => acc + m.tokens, 0) || totalTokens || 1;
  const topModels = cleanModels.slice(0, 8).map((m) => ({
    model: m.model,
    tokens: m.tokens,
    percentage: Math.round((m.tokens / modelTokenTotal) * 1000) / 10,
  }));

  const clients = [...clientTotals.entries()]
    .map(([id, info]) => ({ id, label: formatClientName(id), tokens: info.tokens, activeDays: info.activeDays }))
    .sort((a, b) => b.tokens - a.tokens);

  return {
    username: raw.user?.username || USERNAME,
    profileUrl: PROFILE_URL,
    updatedAt: raw.updatedAt || new Date().toISOString(),
    chartRange: { start: chartStart, end: chartEnd },
    totals: {
      tokens: totalTokens,
      activeDays: toSafeNumber(raw.stats?.activeDays) || days.length,
      sessions: toSafeNumber(raw.stats?.sessionCount),
      messages: totalMessages,
      cacheHitRate,
      breakdown,
    },
    longestStreak,
    currentStreak,
    peakDay,
    clients,
    topModels,
    days,
  };
}

function readExisting(filePath) {
  try {
    if (!fs.existsSync(filePath)) return null;
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

function isSameSnapshot(prev, next) {
  if (!prev) return false;
  return (
    prev.updatedAt === next.updatedAt &&
    prev.totals?.tokens === next.totals?.tokens &&
    prev.totals?.messages === next.totals?.messages &&
    prev.days?.length === next.days?.length
  );
}

async function main() {
  const token = readEnvToken();
  const headers = {
    Accept: 'application/json',
    'User-Agent': 'JeanzSite-Sync/1.0 (+https://tokens.ci)',
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);

  let raw;
  try {
    const res = await fetch(`https://tokens.ci/api/users/${encodeURIComponent(USERNAME)}`, {
      headers,
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    raw = await res.json();
  } finally {
    clearTimeout(timer);
  }

  const next = normalizeTokensCiResponse(raw);
  if (!next || next.days.length === 0) {
    throw new Error('接口返回数据结构异常，放弃覆盖本地缓存');
  }

  const prev = readExisting(OUTPUT_PATH);
  if (isSameSnapshot(prev, next)) {
    console.log(`[sync-token-activity] 数据无更新 (${next.updatedAt}, ${next.totals.tokens} tokens)，跳过写入`);
    return;
  }

  fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
  const tmpPath = `${OUTPUT_PATH}.tmp.${process.pid}`;
  fs.writeFileSync(tmpPath, JSON.stringify(next), 'utf8');
  fs.renameSync(tmpPath, OUTPUT_PATH);
  console.log(`[sync-token-activity] 已更新 ${OUTPUT_PATH} (${next.updatedAt}, ${next.totals.tokens} tokens)`);
}

main().catch((err) => {
  console.error(`[sync-token-activity] 同步失败（保留原缓存）：${err.message}`);
  process.exitCode = 1;
});
