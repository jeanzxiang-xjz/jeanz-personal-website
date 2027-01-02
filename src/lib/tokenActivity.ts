/**
 * tokens.ci 数据拉取、清洗与热力图计算纯函数。
 *
 * 安全与隐私约束：
 * - 读取 Token（TOKENS_CI_READ_TOKEN）仅在服务端构建期或反向代理中读取，绝不进入前端产物。
 * - 所有金额字段（cost / totalCost）在归一化阶段彻底剔除，前端仅展示 Token 消耗、活跃天数、
 *   连击、缓存命中率、客户端及按 Token 占比重算的模型分布。
 */

import { site } from '../data/site';

export interface TokenBreakdown {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
  reasoning: number;
}

export interface DayModelEntry {
  model: string;
  tokens: number;
  messages: number;
}

export interface DayClientEntry {
  client: string;
  tokens: number;
  messages: number;
  breakdown: TokenBreakdown;
  models: DayModelEntry[];
}

export interface ActivityDay {
  date: string; // YYYY-MM-DD
  tokens: number;
  messages: number;
  breakdown: TokenBreakdown;
  clients: DayClientEntry[];
}

export interface ModelShare {
  model: string;
  tokens: number;
  percentage: number; // 按 Token 占比重算（0..100）
}

export interface ClientSummary {
  id: string;
  label: string;
  tokens: number;
  activeDays: number;
}

export interface TokenActivityData {
  username: string;
  profileUrl: string;
  updatedAt: string;
  chartRange: { start: string; end: string };
  totals: {
    tokens: number;
    activeDays: number;
    sessions: number;
    messages: number;
    cacheHitRate: number; // 0..100
    breakdown: TokenBreakdown;
  };
  longestStreak: number;
  currentStreak: number;
  peakDay: { date: string; tokens: number } | null;
  clients: ClientSummary[];
  topModels: ModelShare[];
  days: ActivityDay[];
}

/** 原始 tokens.ci 接口结构（仅声明用到的字段，刻意忽略 cost / totalCost） */
interface RawTokensCiResponse {
  user?: { username?: string };
  stats?: {
    totalTokens?: number;
    inputTokens?: number;
    outputTokens?: number;
    cacheReadTokens?: number;
    cacheWriteTokens?: number;
    reasoningTokens?: number;
    activeDays?: number;
    sessionCount?: number;
  };
  chartRange?: { start?: string; end?: string };
  updatedAt?: string;
  clients?: string[];
  modelUsage?: Array<{ model?: string; tokens?: number }>;
  contributions?: Array<{
    date?: string;
    totals?: { tokens?: number; messages?: number };
    tokenBreakdown?: Partial<TokenBreakdown>;
    clients?: Array<{
      client?: string;
      messages?: number;
      tokens?: Partial<TokenBreakdown>;
      models?: Record<string, { tokens?: number; messages?: number }>;
    }>;
  }>;
}

const CLIENT_DISPLAY_NAMES: Record<string, string> = {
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

export function formatClientName(id: string): string {
  const key = id.trim().toLowerCase();
  if (CLIENT_DISPLAY_NAMES[key]) return CLIENT_DISPLAY_NAMES[key];
  return id
    .split(/[-_]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function toSafeNumber(v: unknown): number {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function normalizeBreakdown(raw?: Partial<TokenBreakdown>): TokenBreakdown {
  return {
    input: toSafeNumber(raw?.input),
    output: toSafeNumber(raw?.output),
    cacheRead: toSafeNumber(raw?.cacheRead),
    cacheWrite: toSafeNumber(raw?.cacheWrite),
    reasoning: toSafeNumber(raw?.reasoning),
  };
}

function sumBreakdown(b: TokenBreakdown): number {
  return b.input + b.output + b.cacheRead + b.cacheWrite + b.reasoning;
}

export function addIsoDays(iso: string, delta: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + delta));
  return dt.toISOString().slice(0, 10);
}

function diffIsoDays(a: string, b: string): number {
  const [ay, am, ad] = a.split('-').map(Number);
  const [by, bm, bd] = b.split('-').map(Number);
  const tA = Date.UTC(ay, (am || 1) - 1, ad || 1);
  const tB = Date.UTC(by, (bm || 1) - 1, bd || 1);
  return Math.round((tB - tA) / 86_400_000);
}

export function computeStreaks(
  activeDates: string[],
  referenceEndDate: string,
): { longestStreak: number; currentStreak: number } {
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

/** 将 tokens.ci 原始响应清洗为无金额、结构精简的前端数据模型 */
export function normalizeTokensCiResponse(
  raw: RawTokensCiResponse,
  profileUrl: string = site.tokensCi.profileUrl,
): TokenActivityData | null {
  if (!raw || !Array.isArray(raw.contributions)) return null;

  const todayIso = new Date().toISOString().slice(0, 10);
  const chartEnd = raw.chartRange?.end || todayIso;
  const chartStart = raw.chartRange?.start || addIsoDays(chartEnd, -365);

  const clientTotals = new Map<string, { tokens: number; activeDays: number }>();
  const days: ActivityDay[] = [];
  let totalMessages = 0;

  for (const item of raw.contributions) {
    if (!item?.date) continue;
    const dayClients: DayClientEntry[] = [];
    let dayMessages = 0;

    for (const c of item.clients ?? []) {
      if (!c?.client) continue;
      const breakdown = normalizeBreakdown(c.tokens);
      const clientModels: DayModelEntry[] = Object.entries(c.models ?? {})
        .map(([model, stats]) => ({
          model,
          tokens: toSafeNumber(stats?.tokens),
          messages: toSafeNumber(stats?.messages),
        }))
        .filter((m) => m.tokens > 0 && m.model !== '<synthetic>')
        .sort((a, b) => b.tokens - a.tokens);

      const clientTokenSum =
        sumBreakdown(breakdown) || clientModels.reduce((acc, m) => acc + m.tokens, 0);
      const clientMsgSum =
        toSafeNumber(c.messages) || clientModels.reduce((acc, m) => acc + m.messages, 0);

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

  const breakdown: TokenBreakdown = {
    input: toSafeNumber(raw.stats?.inputTokens),
    output: toSafeNumber(raw.stats?.outputTokens),
    cacheRead: toSafeNumber(raw.stats?.cacheReadTokens),
    cacheWrite: toSafeNumber(raw.stats?.cacheWriteTokens),
    reasoning: toSafeNumber(raw.stats?.reasoningTokens),
  };

  const totalTokens =
    toSafeNumber(raw.stats?.totalTokens) || days.reduce((sum, d) => sum + d.tokens, 0);
  const cacheDenominator = breakdown.input + breakdown.cacheRead + breakdown.cacheWrite;
  const cacheHitRate =
    cacheDenominator > 0 ? Math.round((breakdown.cacheRead / cacheDenominator) * 1000) / 10 : 0;

  const activeDates = days.map((d) => d.date);
  const { longestStreak, currentStreak } = computeStreaks(activeDates, chartEnd);

  let peakDay: { date: string; tokens: number } | null = null;
  for (const d of days) {
    if (!peakDay || d.tokens > peakDay.tokens) {
      peakDay = { date: d.date, tokens: d.tokens };
    }
  }

  // 按 Token 消耗量重新排序并计算占比（覆盖上游按费用加权的 percentage）
  const cleanModels = (raw.modelUsage ?? [])
    .map((m) => ({
      model: String(m.model ?? '').trim(),
      tokens: toSafeNumber(m.tokens),
    }))
    .filter((m) => m.model && m.model !== 'unknown' && m.model !== '<synthetic>' && m.tokens > 0)
    .sort((a, b) => b.tokens - a.tokens);

  const modelTokenTotal = cleanModels.reduce((acc, m) => acc + m.tokens, 0) || totalTokens || 1;
  const topModels: ModelShare[] = cleanModels.slice(0, 8).map((m) => ({
    model: m.model,
    tokens: m.tokens,
    percentage: Math.round((m.tokens / modelTokenTotal) * 1000) / 10,
  }));

  const clients: ClientSummary[] = [...clientTotals.entries()]
    .map(([id, info]) => ({
      id,
      label: formatClientName(id),
      tokens: info.tokens,
      activeDays: info.activeDays,
    }))
    .sort((a, b) => b.tokens - a.tokens);

  return {
    username: raw.user?.username || site.tokensCi.username,
    profileUrl,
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

/**
 * 基于活跃日的对数分位数计算 4 档阈值（P25 / P55 / P82），
 * 避免原始线性 intensity 分布过度集中于低档的问题。
 */
export function computeQuantileThresholds(values: number[]): [number, number, number] {
  const positive = values.filter((v) => v > 0).sort((a, b) => a - b);
  if (positive.length === 0) return [1, 2, 3];
  const at = (p: number) => {
    const idx = Math.min(positive.length - 1, Math.max(0, Math.floor((positive.length - 1) * p)));
    return positive[idx];
  };
  return [at(0.25), at(0.55), at(0.82)];
}

export function getHeatLevel(value: number, thresholds: [number, number, number]): 0 | 1 | 2 | 3 | 4 {
  if (value <= 0) return 0;
  if (value <= thresholds[0]) return 1;
  if (value <= thresholds[1]) return 2;
  if (value <= thresholds[2]) return 3;
  return 4;
}

export interface CalendarCell {
  date: string;
  inRange: boolean;
  tokens: number;
  messages: number;
  level: 0 | 1 | 2 | 3 | 4;
  day?: ActivityDay;
}

export interface MonthLabel {
  weekIndex: number;
  label: string;
}

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** 构建按周日→周六排列的完整年度日历网格及顶部月份刻度 */
export function buildCalendarGrid(
  chartRange: { start: string; end: string },
  dayValues: Map<string, { tokens: number; messages: number; day?: ActivityDay }>,
  thresholds: [number, number, number],
): { weeks: CalendarCell[][]; months: MonthLabel[] } {
  const [sy, sm, sd] = chartRange.start.split('-').map(Number);
  const startDate = new Date(Date.UTC(sy, (sm || 1) - 1, sd || 1));
  const startDow = startDate.getUTCDay(); // 0 = Sun
  const gridStart = addIsoDays(chartRange.start, -startDow);

  const [ey, em, ed] = chartRange.end.split('-').map(Number);
  const endDate = new Date(Date.UTC(ey, (em || 1) - 1, ed || 1));
  const endDow = endDate.getUTCDay();
  const gridEnd = addIsoDays(chartRange.end, 6 - endDow);

  const totalDays = diffIsoDays(gridStart, gridEnd) + 1;
  const weekCount = Math.ceil(totalDays / 7);

  const weeks: CalendarCell[][] = [];
  const months: MonthLabel[] = [];
  let lastMonth = -1;

  for (let w = 0; w < weekCount; w++) {
    const col: CalendarCell[] = [];
    for (let r = 0; r < 7; r++) {
      const date = addIsoDays(gridStart, w * 7 + r);
      const inRange = date >= chartRange.start && date <= chartRange.end;
      const entry = inRange ? dayValues.get(date) : undefined;
      const tokens = entry?.tokens ?? 0;
      col.push({
        date,
        inRange,
        tokens,
        messages: entry?.messages ?? 0,
        level: inRange ? getHeatLevel(tokens, thresholds) : 0,
        day: entry?.day,
      });
    }

    // 优先取本周第一个落在 chartRange 内的日期来决定月份标签
    const anchor = col.find((c) => c.inRange);
    if (anchor) {
      const monthIdx = Number(anchor.date.slice(5, 7)) - 1;
      if (monthIdx !== lastMonth) {
        // 避免相邻两列标签撞车（至少间隔 3 列，首个除外）
        const prev = months[months.length - 1];
        if (!prev || w - prev.weekIndex >= 3) {
          months.push({ weekIndex: w, label: MONTH_SHORT[monthIdx] ?? '' });
        } else if (months.length === 1 && prev.weekIndex === 0) {
          // 如果首列月末只剩 1–2 天，用新月份替换它避免首部拥挤
          months[0] = { weekIndex: w, label: MONTH_SHORT[monthIdx] ?? '' };
        }
        lastMonth = monthIdx;
      }
    }

    weeks.push(col);
  }

  return { weeks, months };
}

/** 日期所属月份对应的刻度下标；全年跨度首尾可能出现同名月份，取离该列最近的一个 */
export function findMonthIndex(months: MonthLabel[], date: string, weekIndex: number): number {
  const label = MONTH_SHORT[Number(date.slice(5, 7)) - 1];
  let best = -1;
  months.forEach((m, i) => {
    if (m.label !== label) return;
    if (best < 0 || Math.abs(m.weekIndex - weekIndex) < Math.abs(months[best].weekIndex - weekIndex)) {
      best = i;
    }
  });
  return best;
}

export interface RankedValue {
  value: number;
  rank: number; // 1 起；无数据时为 0
}

export interface HeatmapInsights {
  activeDays: number;
  activeWeekdays: number;
  activeWeeks: number;
  dailyAverage: number;
  dayRank: Map<string, number>;
  /** 下标 0 = 周日，值为该星期几在活跃日上的平均消耗 */
  weekdays: RankedValue[];
  /** 与网格列一一对应，值为该周合计 */
  weeks: RankedValue[];
}

function rankDescending(values: number[]): RankedValue[] {
  const order = values
    .map((value, index) => ({ value, index }))
    .filter((v) => v.value > 0)
    .sort((a, b) => b.value - a.value);
  const ranked: RankedValue[] = values.map((value) => ({ value, rank: 0 }));
  order.forEach((v, i) => {
    ranked[v.index].rank = i + 1;
  });
  return ranked;
}

/** 为单日浮层提供参照系：日均、全年排名，以及所在行（星期）与所在列（周）的水平 */
export function computeHeatmapInsights(weeks: CalendarCell[][]): HeatmapInsights {
  const active = weeks.flat().filter((c) => c.inRange && c.tokens > 0);
  const weekdays = rankDescending(
    Array.from({ length: 7 }, (_, row) => {
      const values = weeks.map((w) => w[row]).filter((c) => c?.inRange && c.tokens > 0);
      return values.length ? values.reduce((sum, c) => sum + c.tokens, 0) / values.length : 0;
    }),
  );
  const weekTotals = rankDescending(
    weeks.map((w) => w.reduce((sum, c) => sum + (c.inRange ? c.tokens : 0), 0)),
  );
  const total = active.reduce((sum, c) => sum + c.tokens, 0);
  const sorted = [...active].sort((a, b) => b.tokens - a.tokens);

  return {
    activeDays: active.length,
    activeWeekdays: weekdays.filter((w) => w.rank > 0).length,
    activeWeeks: weekTotals.filter((w) => w.rank > 0).length,
    dailyAverage: active.length ? total / active.length : 0,
    dayRank: new Map(sorted.map((c, i) => [c.date, i + 1])),
    weekdays,
    weeks: weekTotals,
  };
}

export function formatCompactTokens(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return '0';
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(2)}B`;
  if (n >= 100_000_000) return `${(n / 1_000_000).toFixed(0)}M`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 10_000) return `${(n / 1_000).toFixed(0)}K`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(Math.round(n));
}

const WEEKDAYS_CN = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

export function formatDayParts(iso: string): { day: string; weekday: string; year: string } {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  return { day: `${m}月${d}日`, weekday: WEEKDAYS_CN[dt.getUTCDay()] ?? '', year: String(y) };
}

export function formatRelativeTime(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '近期同步';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return '刚刚同步';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} 分钟前`;
  if (diffSec < 86_400) return `${Math.floor(diffSec / 3600)} 小时前`;
  const days = Math.floor(diffSec / 86_400);
  if (days <= 30) return `${days} 天前`;
  return iso.slice(0, 10);
}

/** 兼容已清洗的本地缓存 JSON（TokenActivityData）和原始 tokens.ci 响应 */
export function parseTokenActivityPayload(
  payload: unknown,
  profileUrl: string = site.tokensCi.profileUrl,
): TokenActivityData | null {
  if (!payload || typeof payload !== 'object') return null;
  const obj = payload as Record<string, unknown>;
  if (Array.isArray(obj.days) && obj.totals && obj.chartRange) {
    return obj as unknown as TokenActivityData;
  }
  return normalizeTokensCiResponse(obj as RawTokensCiResponse, profileUrl);
}
