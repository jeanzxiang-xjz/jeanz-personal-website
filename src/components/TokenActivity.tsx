import { animate, utils, type JSAnimation } from 'animejs';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  buildCalendarGrid,
  computeQuantileThresholds,
  computeStreaks,
  formatClientName,
  formatCompactTokens,
  formatDateCn,
  formatRelativeTime,
  parseTokenActivityPayload,
  type ActivityDay,
  type CalendarCell,
  type ModelShare,
  type TokenActivityData,
  type TokenBreakdown,
} from '../lib/tokenActivity';
import './token-activity.css';

interface Props {
  initialData: TokenActivityData;
  liveEndpoint?: string;
}

interface TooltipState {
  cell: CalendarCell;
  x: number;
  y: number;
  placeBelow: boolean;
  pinned: boolean;
  visible: boolean;
}

const MAX_CLIENT_PILLS = 4;
const MODEL_SLOTS = [0, 1, 2, 3] as const;

/** 会话级前端缓存：同会话内切回首页不再重复请求或重绘 */
const CLIENT_CACHE_TTL_MS = 10 * 60 * 1000;
let cachedTokenActivity: { data: TokenActivityData; fetchedAt: number } | null = null;

function isSameActivityData(a: TokenActivityData, b: TokenActivityData): boolean {
  return (
    a.updatedAt === b.updatedAt &&
    a.totals.tokens === b.totals.tokens &&
    a.days.length === b.days.length
  );
}

const useIsomorphicLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Mebius 同款高帧率数值过渡组件：
 * 使用 animejs outExpo 曲线在 requestAnimationFrame 中直接更新 DOM 文本，
 * 并在中途被打断时从当前在途数值无缝反向/接力滚动，零额外 React 重渲染开销。
 */
function AnimatedNumber({
  value,
  format,
  duration = 560,
  className,
}: {
  value: number;
  format: (val: number) => string;
  duration?: number;
  className?: string;
}) {
  const spanRef = useRef<HTMLSpanElement>(null);
  const initialTextRef = useRef<string>(format(value));
  const currentRef = useRef<number>(value);
  const animRef = useRef<JSAnimation | null>(null);

  useIsomorphicLayoutEffect(() => {
    const el = spanRef.current;
    if (!el) return;
    if (prefersReducedMotion() || Math.abs(currentRef.current - value) < 0.001) {
      animRef.current?.cancel();
      currentRef.current = value;
      el.textContent = format(value);
      return;
    }

    animRef.current?.cancel();
    const state = { n: currentRef.current };
    el.textContent = format(state.n);
    animRef.current = animate(state, {
      n: value,
      duration,
      ease: 'outExpo',
      onUpdate: () => {
        currentRef.current = state.n;
        el.textContent = format(state.n);
      },
      onComplete: () => {
        currentRef.current = value;
        el.textContent = format(value);
      },
    });
  }, [value, format, duration]);

  useEffect(
    () => () => {
      animRef.current?.cancel();
    },
    [],
  );

  return (
    <span ref={spanRef} className={className}>
      {initialTextRef.current}
    </span>
  );
}

function ModelName({ name, className }: { name: string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const prevRef = useRef(name);
  const animRef = useRef<JSAnimation | null>(null);

  useIsomorphicLayoutEffect(() => {
    const el = ref.current;
    if (!el || prevRef.current === name) return;
    prevRef.current = name;
    animRef.current?.cancel();
    if (prefersReducedMotion()) {
      utils.set(el, { opacity: 1, translateY: 0 });
      return;
    }
    animRef.current = animate(el, {
      opacity: [0.35, 1],
      translateY: [2, 0],
      duration: 240,
      ease: 'outExpo',
      onComplete: () => {
        el.style.removeProperty('opacity');
        el.style.removeProperty('transform');
      },
    });
  }, [name]);

  useEffect(() => () => { animRef.current?.cancel(); }, []);

  return (
    <span ref={ref} className={className} title={name}>
      {name}
    </span>
  );
}

const fmtInt = (v: number) => String(Math.round(v));
const fmtPct = (v: number) => `${v.toFixed(1)}%`;
const fmtTipTokens = (v: number) => `${formatCompactTokens(v)} tokens`;
const fmtTipMsgs = (v: number) => `${Math.max(1, Math.round(v)).toLocaleString('en-US')} 次对话`;

/**
 * 固定 4 槽位 + 其他 暖琥珀模型占比条：
 * 统一采用 animejs outExpo 与数字滚动、筛选滑块同帧率连续插值，
 * 避免 CSS transition: flex-grow 在主题切换或快速连点时出现帧冻结。
 */
function ModelBar({ models }: { models: ModelShare[] }) {
  const targets = useMemo(() => {
    const sumPct = models.reduce((acc, m) => acc + m.percentage, 0);
    const otherPct = Math.max(0, Math.round((100 - sumPct) * 10) / 10);
    const list = MODEL_SLOTS.map((i) => {
      const pct = models[i]?.percentage ?? 0;
      return pct > 0 ? Math.max(pct, 1.5) : 0;
    });
    list.push(otherPct > 0.5 ? otherPct : 0);
    return list;
  }, [models]);

  const segRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const currentRef = useRef<number[]>(targets);
  const animRef = useRef<JSAnimation | null>(null);
  const initialTargetsRef = useRef<number[]>(targets);

  const applyWeights = useCallback((weights: number[]) => {
    weights.forEach((w, idx) => {
      const el = segRefs.current[idx];
      if (!el) return;
      const safe = Math.max(0, w);
      el.style.flexGrow = String(safe);
      el.style.opacity = safe > 0.04 ? '1' : '0';
      el.style.boxShadow = idx < 4 && safe > 0.35 ? 'inset -1.5px 0 0 var(--background)' : 'none';
    });
  }, []);

  useIsomorphicLayoutEffect(() => {
    const from = currentRef.current;
    const changed = targets.some((t, i) => Math.abs((from[i] ?? 0) - t) > 0.01);
    if (!changed) return;

    animRef.current?.cancel();
    if (prefersReducedMotion()) {
      currentRef.current = [...targets];
      applyWeights(targets);
      return;
    }

    const state = { w0: from[0] ?? 0, w1: from[1] ?? 0, w2: from[2] ?? 0, w3: from[3] ?? 0, w4: from[4] ?? 0 };
    animRef.current = animate(state, {
      w0: targets[0] ?? 0,
      w1: targets[1] ?? 0,
      w2: targets[2] ?? 0,
      w3: targets[3] ?? 0,
      w4: targets[4] ?? 0,
      duration: 520,
      ease: 'outExpo',
      onUpdate: () => {
        const next = [state.w0, state.w1, state.w2, state.w3, state.w4];
        currentRef.current = next;
        applyWeights(next);
      },
      onComplete: () => {
        currentRef.current = [...targets];
        applyWeights(targets);
      },
    });
  }, [targets, applyWeights]);

  useEffect(
    () => () => {
      animRef.current?.cancel();
    },
    [],
  );

  const sumPct = models.reduce((acc, m) => acc + m.percentage, 0);
  const otherPct = Math.max(0, Math.round((100 - sumPct) * 10) / 10);

  return (
    <div className="ta-model-bar" aria-label="主力模型 Token 消耗占比">
      {MODEL_SLOTS.map((slotIdx) => {
        const m = models[slotIdx];
        const initW = initialTargetsRef.current[slotIdx] ?? 0;
        return (
          <span
            key={slotIdx}
            ref={(el) => {
              segRefs.current[slotIdx] = el;
            }}
            className="ta-model-seg"
            data-slot={slotIdx}
            style={{
              flexGrow: initW,
              opacity: initW > 0 ? 1 : 0,
            }}
            title={m ? `${m.model} · ${formatCompactTokens(m.tokens)} tokens (${m.percentage}%)` : undefined}
          />
        );
      })}
      <span
        ref={(el) => {
          segRefs.current[4] = el;
        }}
        className="ta-model-seg"
        data-slot="other"
        style={{
          flexGrow: initialTargetsRef.current[4] ?? 0,
          opacity: (initialTargetsRef.current[4] ?? 0) > 0 ? 1 : 0,
        }}
        title={otherPct > 0.5 ? `其他模型 (${otherPct}%)` : undefined}
      />
    </div>
  );
}

function sumBreakdowns(list: TokenBreakdown[]): TokenBreakdown {
  return list.reduce<TokenBreakdown>(
    (acc, b) => ({
      input: acc.input + b.input,
      output: acc.output + b.output,
      cacheRead: acc.cacheRead + b.cacheRead,
      cacheWrite: acc.cacheWrite + b.cacheWrite,
      reasoning: acc.reasoning + b.reasoning,
    }),
    { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, reasoning: 0 },
  );
}

function getDayDetailsForClient(
  day: ActivityDay | undefined,
  selectedClient: string,
): {
  tokens: number;
  messages: number;
  breakdown: TokenBreakdown;
  models: Array<{ clientLabel: string; model: string; tokens: number }>;
} | null {
  if (!day) return null;

  if (selectedClient === 'all') {
    const models: Array<{ clientLabel: string; model: string; tokens: number }> = [];
    for (const c of day.clients) {
      const clientLabel = formatClientName(c.client);
      for (const m of c.models) {
        models.push({ clientLabel, model: m.model, tokens: m.tokens });
      }
    }
    models.sort((a, b) => b.tokens - a.tokens);
    return {
      tokens: day.tokens,
      messages: day.messages,
      breakdown: day.breakdown,
      models: models.slice(0, 4),
    };
  }

  const matched = day.clients.find((c) => c.client === selectedClient);
  if (!matched) return null;
  const clientLabel = formatClientName(matched.client);
  return {
    tokens: matched.tokens,
    messages: matched.messages,
    breakdown: matched.breakdown,
    models: matched.models.slice(0, 4).map((m) => ({
      clientLabel,
      model: m.model,
      tokens: m.tokens,
    })),
  };
}

export default function TokenActivity({ initialData, liveEndpoint = '/token-activity.json' }: Props) {
  const [data, setData] = useState<TokenActivityData>(initialData);
  const [isLive, setIsLive] = useState(false);
  const [selectedClient, setSelectedClient] = useState<string>('all');
  const [hoveredFilter, setHoveredFilter] = useState<string | null>(null);
  const [hoverLevel, setHoverLevel] = useState<number | null>(null);
  const [lockedLevel, setLockedLevel] = useState<number | null>(null);
  const shownLevel = hoverLevel ?? lockedLevel;
  const [tipState, setTipState] = useState<TooltipState | null>(null);

  const wrapRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);

  // 顶部筛选栏双滑块引用
  const filterGroupRef = useRef<HTMLDivElement>(null);
  const hoverThumbRef = useRef<HTMLSpanElement>(null);
  const activeThumbRef = useRef<HTMLSpanElement>(null);
  const activeThumbAnimRef = useRef<JSAnimation | null>(null);
  const hoverThumbAnimRef = useRef<JSAnimation | null>(null);
  const activeThumbReadyRef = useRef(false);
  const hoverThumbVisibleRef = useRef(false);

  // 热力格波浪过渡引用
  const prevLevelsRef = useRef<Map<string, number> | null>(null);
  const prevClientRef = useRef<string>(selectedClient);
  const cellAnimsRef = useRef<JSAnimation[]>([]);

  // 毛玻璃浮层单节点滑行与渐显引用
  const tipCardRef = useRef<HTMLDivElement>(null);
  const tipMoveAnimRef = useRef<JSAnimation | null>(null);
  const tipFadeAnimRef = useRef<JSAnimation | null>(null);
  const tipWasVisibleRef = useRef(false);
  const tipGenRef = useRef(0);
  const hoverEnterTimerRef = useRef<number | undefined>(undefined);
  const hoverLeaveTimerRef = useRef<number | undefined>(undefined);
  const cellAnchorElRef = useRef<HTMLElement | null>(null);

  // 挂载后从本地静态缓存文件静默检查更新（命中会话缓存或数据无变化时跳过重绘）
  useEffect(() => {
    if (!liveEndpoint) return;

    if (cachedTokenActivity && Date.now() - cachedTokenActivity.fetchedAt < CLIENT_CACHE_TTL_MS) {
      if (!isSameActivityData(initialData, cachedTokenActivity.data)) {
        setData(cachedTokenActivity.data);
      }
      setIsLive(true);
      return;
    }

    const controller = new AbortController();
    fetch(liveEndpoint, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!json) return;
        const parsed = parseTokenActivityPayload(json, initialData.profileUrl);
        if (!parsed) return;
        cachedTokenActivity = { data: parsed, fetchedAt: Date.now() };
        if (!isSameActivityData(initialData, parsed)) {
          setData(parsed);
        }
        setIsLive(true);
      })
      .catch(() => {
        // 静默保留首屏快照
      });
    return () => controller.abort();
  }, [liveEndpoint, initialData]);

  // 移动端窄屏自动将横向滚动条定位到最新活跃月份（最右侧）
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    if (el.scrollWidth > el.clientWidth + 4) {
      el.scrollLeft = el.scrollWidth - el.clientWidth;
    }
  }, [data.chartRange.end]);

  // 按所选客户端派生热力图网格与汇总指标
  const view = useMemo(() => {
    const dayMap = new Map<string, { tokens: number; messages: number; day?: ActivityDay }>();
    const activeValues: number[] = [];
    const activeDates: string[] = [];
    const breakdowns: TokenBreakdown[] = [];
    let totalTokens = 0;
    let peakDay: { date: string; tokens: number } | null = null;
    const modelTotals = new Map<string, number>();

    for (const day of data.days) {
      if (selectedClient === 'all') {
        dayMap.set(day.date, { tokens: day.tokens, messages: day.messages, day });
        if (day.tokens > 0) {
          activeValues.push(day.tokens);
          activeDates.push(day.date);
          if (!peakDay || day.tokens > peakDay.tokens) {
            peakDay = { date: day.date, tokens: day.tokens };
          }
        }
      } else {
        const entry = day.clients.find((c) => c.client === selectedClient);
        if (entry && entry.tokens > 0) {
          dayMap.set(day.date, { tokens: entry.tokens, messages: entry.messages, day });
          activeValues.push(entry.tokens);
          activeDates.push(day.date);
          breakdowns.push(entry.breakdown);
          totalTokens += entry.tokens;
          if (!peakDay || entry.tokens > peakDay.tokens) {
            peakDay = { date: day.date, tokens: entry.tokens };
          }
          for (const m of entry.models) {
            modelTotals.set(m.model, (modelTotals.get(m.model) ?? 0) + m.tokens);
          }
        }
      }
    }

    const thresholds = computeQuantileThresholds(activeValues);
    const { weeks, months } = buildCalendarGrid(data.chartRange, dayMap, thresholds);

    if (selectedClient === 'all') {
      return {
        weeks,
        months,
        totalTokens: data.totals.tokens,
        activeDays: data.totals.activeDays,
        longestStreak: data.longestStreak,
        cacheHitRate: data.totals.cacheHitRate,
        peakDay: data.peakDay,
        topModels: data.topModels.slice(0, 4),
      };
    }

    const { longestStreak } = computeStreaks(activeDates, data.chartRange.end);
    const bd = sumBreakdowns(breakdowns);
    const cacheDenom = bd.input + bd.cacheRead + bd.cacheWrite;
    const cacheHitRate = cacheDenom > 0 ? Math.round((bd.cacheRead / cacheDenom) * 1000) / 10 : 0;
    const modelList = [...modelTotals.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4);
    const modelSum = [...modelTotals.values()].reduce((a, b) => a + b, 0) || totalTokens || 1;
    const topModels = modelList.map(([model, tokens]) => ({
      model,
      tokens,
      percentage: Math.round((tokens / modelSum) * 1000) / 10,
    }));

    return {
      weeks,
      months,
      totalTokens,
      activeDays: activeDates.length,
      longestStreak,
      cacheHitRate,
      peakDay,
      topModels,
    };
  }, [data, selectedClient]);

  const topClients = useMemo(() => data.clients.slice(0, MAX_CLIENT_PILLS), [data.clients]);

  // ---------- 动效 1：顶部筛选框 Active 选中滑块平滑滑行 ----------
  const selectedClientRef = useRef(selectedClient);
  selectedClientRef.current = selectedClient;

  const positionActiveThumb = useCallback((clientId: string, animateSlide: boolean) => {
    const group = filterGroupRef.current;
    const thumb = activeThumbRef.current;
    if (!group || !thumb) return;
    const targetBtn = group.querySelector<HTMLElement>(`[data-filter-id="${clientId}"]`);
    if (!targetBtn) return;

    const x = targetBtn.offsetLeft;
    const y = targetBtn.offsetTop;
    const w = targetBtn.offsetWidth;
    const h = targetBtn.offsetHeight;

    if (!animateSlide || !activeThumbReadyRef.current || prefersReducedMotion()) {
      activeThumbAnimRef.current?.cancel();
      utils.set(thumb, { translateX: x, translateY: y, width: w, height: h, opacity: 1 });
      activeThumbReadyRef.current = true;
      group.dataset.ready = 'true';
      return;
    }

    activeThumbAnimRef.current?.cancel();
    activeThumbAnimRef.current = animate(thumb, {
      translateX: x,
      translateY: y,
      width: w,
      height: h,
      opacity: 1,
      duration: 460,
      ease: 'outExpo',
    });
  }, []);

  useIsomorphicLayoutEffect(() => {
    positionActiveThumb(selectedClient, activeThumbReadyRef.current);
  }, [selectedClient, topClients.length, positionActiveThumb]);

  useEffect(() => {
    const group = filterGroupRef.current;
    if (!group || typeof ResizeObserver === 'undefined') return;
    let lastW = group.offsetWidth;
    let lastH = group.offsetHeight;
    const ro = new ResizeObserver(() => {
      const nextW = group.offsetWidth;
      const nextH = group.offsetHeight;
      if (nextW === lastW && nextH === lastH) return;
      lastW = nextW;
      lastH = nextH;
      positionActiveThumb(selectedClientRef.current, false);
    });
    ro.observe(group);
    return () => ro.disconnect();
  }, [positionActiveThumb]);

  // ---------- 动效 1b：顶部筛选框 Hover 跟随滑块平滑滑行 ----------
  useIsomorphicLayoutEffect(() => {
    const group = filterGroupRef.current;
    const thumb = hoverThumbRef.current;
    if (!group || !thumb) return;

    if (!hoveredFilter) {
      hoverThumbVisibleRef.current = false;
      hoverThumbAnimRef.current?.cancel();
      if (prefersReducedMotion()) {
        utils.set(thumb, { opacity: 0 });
      } else {
        hoverThumbAnimRef.current = animate(thumb, {
          opacity: 0,
          scale: 0.96,
          duration: 180,
          ease: 'outQuad',
        });
      }
      return;
    }

    const btn = group.querySelector<HTMLElement>(`[data-filter-id="${hoveredFilter}"]`);
    if (!btn) return;
    const x = btn.offsetLeft;
    const y = btn.offsetTop;
    const w = btn.offsetWidth;
    const h = btn.offsetHeight;

    hoverThumbAnimRef.current?.cancel();
    if (prefersReducedMotion()) {
      utils.set(thumb, { translateX: x, translateY: y, width: w, height: h, opacity: 1, scale: 1 });
      hoverThumbVisibleRef.current = true;
      return;
    }

    if (!hoverThumbVisibleRef.current) {
      utils.set(thumb, { translateX: x, translateY: y, width: w, height: h, scale: 0.94 });
      hoverThumbVisibleRef.current = true;
      hoverThumbAnimRef.current = animate(thumb, {
        opacity: 1,
        scale: 1,
        duration: 220,
        ease: 'outQuad',
      });
    } else {
      hoverThumbAnimRef.current = animate(thumb, {
        translateX: x,
        translateY: y,
        width: w,
        height: h,
        opacity: 1,
        scale: 1,
        duration: 340,
        ease: 'outExpo',
      });
    }
  }, [hoveredFilter]);

  // ---------- 动效 2：热力图切换客户端时的 53 列左→右波浪平滑重绘（彻底消除闪烁） ----------
  useIsomorphicLayoutEffect(() => {
    const nextMap = new Map<string, number>();
    for (const week of view.weeks) {
      for (const cell of week) {
        if (cell.inRange) nextMap.set(cell.date, cell.level);
      }
    }

    const prevMap = prevLevelsRef.current;
    const clientChanged = prevClientRef.current !== selectedClient;
    prevLevelsRef.current = nextMap;
    prevClientRef.current = selectedClient;

    const wrap = wrapRef.current;
    const grid = gridRef.current;
    if (!prevMap || !clientChanged || !wrap || !grid || prefersReducedMotion()) return;

    const cs = getComputedStyle(wrap);
    const palette = [0, 1, 2, 3, 4].map(
      (lv) => cs.getPropertyValue(`--ta-heat-${lv}`).trim() || '#19191e',
    );

    // 取消上一轮未走完的波浪实例；inline style.backgroundColor 会保留在途实时色值供本轮无缝接力
    cellAnimsRef.current.forEach((anim) => anim.cancel());
    cellAnimsRef.current = [];

    const cellEls = grid.querySelectorAll<HTMLElement>(".ta-cell[data-in-range='true']");
    cellEls.forEach((el) => {
      const date = el.dataset.date ?? '';
      const wasLevel = prevMap.get(date) ?? 0;
      const toLevel = nextMap.get(date) ?? 0;
      const inFlightBg = el.style.backgroundColor;

      if (!inFlightBg && wasLevel === toLevel) return;

      const fromColor = inFlightBg || palette[wasLevel];
      const toColor = palette[toLevel];
      const col = Number(el.dataset.col ?? 0);
      const row = Number(el.dataset.row ?? 0);
      const delay = col * 4.2 + row * 5.5;
      const lightUp = wasLevel === 0 && toLevel > 0;

      // 在浏览器绘制前立即锁定起点色值，防止波浪延迟期间提前闪现目标等级色
      el.style.backgroundColor = fromColor;

      const anim = animate(el, {
        backgroundColor: [fromColor, toColor],
        ...(lightUp ? { scale: [0.88, 1] } : {}),
        duration: 360,
        delay,
        ease: 'outExpo',
        onComplete: () => {
          el.style.removeProperty('background-color');
          el.style.removeProperty('transform');
        },
      });
      cellAnimsRef.current.push(anim);
    });
  }, [view.weeks, selectedClient]);

  // 切换全站深浅主题时立即释放行内色值，保证 CSS 变量零延迟同步切换
  useEffect(() => {
    const clearCellInlineStyles = () => {
      cellAnimsRef.current.forEach((anim) => anim.cancel());
      cellAnimsRef.current = [];
      gridRef.current?.querySelectorAll<HTMLElement>('.ta-cell').forEach((el) => {
        el.style.removeProperty('background-color');
        el.style.removeProperty('transform');
      });
    };
    document.addEventListener('theme-change', clearCellInlineStyles);
    return () => {
      document.removeEventListener('theme-change', clearCellInlineStyles);
      cellAnimsRef.current.forEach((anim) => anim.cancel());
    };
  }, []);

  // ---------- 动效 3：毛玻璃浮层柔光渐显 + 跨格阻尼滑行跟随 ----------
  const clearHoverTimers = useCallback(() => {
    window.clearTimeout(hoverEnterTimerRef.current);
    window.clearTimeout(hoverLeaveTimerRef.current);
  }, []);

  useEffect(
    () => () => {
      clearHoverTimers();
      activeThumbAnimRef.current?.cancel();
      hoverThumbAnimRef.current?.cancel();
      tipMoveAnimRef.current?.cancel();
      tipFadeAnimRef.current?.cancel();
    },
    [clearHoverTimers],
  );

  const computeCellPosition = useCallback((el: HTMLElement) => {
    const wrap = wrapRef.current;
    if (!wrap) return { x: 0, y: 0, placeBelow: false };
    const wrapRect = wrap.getBoundingClientRect();
    const cellRect = el.getBoundingClientRect();
    const centerX = cellRect.left - wrapRect.left + cellRect.width / 2;
    const tipWidth = Math.min(256, wrapRect.width);
    const left = Math.max(0, Math.min(wrapRect.width - tipWidth + 12, centerX - tipWidth / 2));
    const placeBelow = cellRect.top < 210;
    const anchorY = placeBelow
      ? cellRect.bottom - wrapRect.top + 10
      : cellRect.top - wrapRect.top - 10;
    return { x: Math.round(left), y: Math.round(anchorY), placeBelow };
  }, []);

  const dismissTooltip = useCallback(
    (immediate = false) => {
      clearHoverTimers();
      if (immediate || prefersReducedMotion()) {
        tipGenRef.current += 1;
        tipWasVisibleRef.current = false;
        setTipState(null);
        return;
      }
      setTipState((prev) => (prev && prev.visible ? { ...prev, visible: false, pinned: false } : prev));
    },
    [clearHoverTimers],
  );

  const previewCell = useCallback(
    (cell: CalendarCell, el: HTMLElement, immediate = false) => {
      clearHoverTimers();
      if (tipState?.pinned && tipState.visible) return;
      const open = () => {
        cellAnchorElRef.current = el;
        const pos = computeCellPosition(el);
        setTipState({
          cell,
          ...pos,
          pinned: false,
          visible: true,
        });
      };
      if (immediate || tipState?.visible) open();
      else hoverEnterTimerRef.current = window.setTimeout(open, 55);
    },
    [clearHoverTimers, computeCellPosition, tipState?.pinned, tipState?.visible],
  );

  const scheduleHoverDismiss = useCallback(() => {
    window.clearTimeout(hoverEnterTimerRef.current);
    window.clearTimeout(hoverLeaveTimerRef.current);
    hoverLeaveTimerRef.current = window.setTimeout(() => {
      setTipState((prev) => {
        if (!prev || prev.pinned) return prev;
        return prev.visible ? { ...prev, visible: false } : prev;
      });
    }, 75);
  }, []);

  const pinCell = useCallback(
    (cell: CalendarCell, el: HTMLElement) => {
      clearHoverTimers();
      if (tipState?.pinned && tipState.visible && tipState.cell.date === cell.date) {
        dismissTooltip();
        return;
      }
      cellAnchorElRef.current = el;
      const pos = computeCellPosition(el);
      setTipState({
        cell,
        ...pos,
        pinned: true,
        visible: true,
      });
    },
    [clearHoverTimers, computeCellPosition, dismissTooltip, tipState],
  );

  // 同步驱动单层毛玻璃浮层的坐标阻尼滑行与柔光出入场动画
  useIsomorphicLayoutEffect(() => {
    const card = tipCardRef.current;
    if (!tipState || !card) {
      tipWasVisibleRef.current = false;
      return;
    }

    const reduced = prefersReducedMotion();
    const gen = ++tipGenRef.current;
    const cardH = card.offsetHeight;
    const targetX = tipState.x;
    const targetY = tipState.placeBelow ? tipState.y : tipState.y - cardH;

    if (tipState.visible) {
      if (!tipWasVisibleRef.current) {
        tipMoveAnimRef.current?.cancel();
        tipFadeAnimRef.current?.cancel();
        tipWasVisibleRef.current = true;

        if (reduced) {
          utils.set(card, { translateX: targetX, translateY: targetY, opacity: 1, scale: 1 });
        } else {
          const enterOffset = tipState.placeBelow ? -7 : 7;
          utils.set(card, { translateX: targetX, translateY: targetY + enterOffset, opacity: 0, scale: 0.94 });
          tipFadeAnimRef.current = animate(card, {
            translateY: targetY,
            opacity: 1,
            scale: 1,
            duration: 300,
            ease: 'outExpo',
          });
        }
      } else {
        tipMoveAnimRef.current?.cancel();
        tipFadeAnimRef.current?.cancel();
        if (reduced) {
          utils.set(card, { translateX: targetX, translateY: targetY, opacity: 1, scale: 1 });
        } else {
          tipMoveAnimRef.current = animate(card, {
            translateX: targetX,
            translateY: targetY,
            opacity: 1,
            scale: 1,
            duration: 340,
            ease: 'outExpo',
          });
        }
      }
    } else {
      tipMoveAnimRef.current?.cancel();
      tipFadeAnimRef.current?.cancel();
      const exitOffset = tipState.placeBelow ? -5 : 5;
      tipFadeAnimRef.current = animate(card, {
        translateY: targetY + exitOffset,
        opacity: 0,
        scale: 0.96,
        duration: 210,
        ease: 'outQuad',
        onComplete: () => {
          if (tipGenRef.current === gen) {
            tipWasVisibleRef.current = false;
            setTipState(null);
          }
        },
      });
    }
  }, [tipState?.x, tipState?.y, tipState?.visible, tipState?.placeBelow, tipState?.cell.date]);

  // 点击外部或按 Esc 关闭浮层
  useEffect(() => {
    if (!tipState?.visible) return;
    const onPointerDown = (e: PointerEvent) => {
      if (
        !(e.target instanceof Element) ||
        !wrapRef.current?.contains(e.target) ||
        !e.target.closest('.ta-cell, .ta-tooltip')
      ) {
        dismissTooltip();
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (document.activeElement?.closest('.ta-tooltip')) {
          cellAnchorElRef.current?.focus();
        }
        dismissTooltip();
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [tipState?.visible, dismissTooltip]);

  // 滚动或改变窗口大小时同步校准已固定的浮层坐标
  const syncPinnedPosition = useCallback(() => {
    const el = cellAnchorElRef.current;
    const port = scrollRef.current?.getBoundingClientRect();
    if (!el || !port || !tipState?.visible) return;
    const rect = el.getBoundingClientRect();
    const inViewport =
      rect.right > port.left &&
      rect.left < port.right &&
      rect.bottom > 0 &&
      rect.top < window.innerHeight;
    if (!tipState.pinned || !inViewport) {
      dismissTooltip();
      return;
    }
    const pos = computeCellPosition(el);
    setTipState((prev) => (prev && prev.visible ? { ...prev, ...pos } : prev));
  }, [computeCellPosition, dismissTooltip, tipState?.pinned, tipState?.visible]);

  useEffect(() => {
    window.addEventListener('resize', syncPinnedPosition);
    window.addEventListener('scroll', syncPinnedPosition, { passive: true });
    return () => {
      window.removeEventListener('resize', syncPinnedPosition);
      window.removeEventListener('scroll', syncPinnedPosition);
    };
  }, [syncPinnedPosition]);

  const selectClient = useCallback(
    (client: string) => {
      dismissTooltip(true);
      setSelectedClient((curr) => (curr === client ? 'all' : client));
    },
    [dismissTooltip],
  );

  const activeDetails = useMemo(
    () => (tipState ? getDayDetailsForClient(tipState.cell.day, selectedClient) : null),
    [tipState, selectedClient],
  );

  const syncLabel = isLive ? 'Live' : formatRelativeTime(data.updatedAt);
  const gridColsStyle = { gridTemplateColumns: `repeat(${view.weeks.length}, minmax(0, 1fr))` };

  return (
    <div
      id="token-activity"
      ref={wrapRef}
      className="ta-wrap mt-7 border-t border-border/80 pt-5"
      aria-label="Token Activity 热力图"
    >
      {/* 1. 头部：标题 + 数据源状态 + 双滑块丝滑客户端筛选槽 */}
      <div className="ta-header">
        <div className="ta-title-group">
          <h2 className="ta-title">Token Activity</h2>
          <a
            href={data.profileUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="ta-source-link"
            title={`在 tokens.ci 查看完整记录（${syncLabel}）`}
          >
            <span className="ta-live-dot" data-live={isLive ? 'true' : 'false'} aria-hidden="true" />
            <span>tokens.ci</span>
            <span aria-hidden="true">↗</span>
          </a>
        </div>

        <div
          ref={filterGroupRef}
          className="ta-filters"
          role="group"
          aria-label="按 AI 客户端筛选"
          onPointerLeave={() => setHoveredFilter(null)}
        >
          <span ref={hoverThumbRef} className="ta-filter-hover" aria-hidden="true" />
          <span ref={activeThumbRef} className="ta-filter-active" aria-hidden="true" />

          <button
            type="button"
            data-filter-id="all"
            className="ta-filter-btn"
            aria-pressed={selectedClient === 'all'}
            onPointerEnter={(e) => {
              if (e.pointerType === 'mouse') setHoveredFilter('all');
            }}
            onFocus={(e) => {
              if (e.currentTarget.matches(':focus-visible')) setHoveredFilter('all');
            }}
            onBlur={() => setHoveredFilter(null)}
            onClick={() => selectClient('all')}
          >
            全部
          </button>

          {topClients.map((client) => {
            const clientLabel = formatClientName(client.id);
            return (
              <button
                key={client.id}
                type="button"
                data-filter-id={client.id}
                className="ta-filter-btn"
                aria-pressed={selectedClient === client.id}
                onPointerEnter={(e) => {
                  if (e.pointerType === 'mouse') setHoveredFilter(client.id);
                }}
                onFocus={(e) => {
                  if (e.currentTarget.matches(':focus-visible')) setHoveredFilter(client.id);
                }}
                onBlur={() => setHoveredFilter(null)}
                onClick={() => selectClient(client.id)}
                title={`${clientLabel}：${formatCompactTokens(client.tokens)} tokens · ${client.activeDays} 活跃天`}
              >
                {clientLabel}
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. 53 周 × 7 天琥珀橙热力图主体 */}
      <div
        ref={scrollRef}
        className="ta-scroll"
        onScroll={syncPinnedPosition}
        onPointerLeave={() => {
          if (!tipState?.pinned) scheduleHoverDismiss();
        }}
        onBlur={(e) => {
          if (!tipState?.pinned && !e.currentTarget.contains(e.relatedTarget)) {
            dismissTooltip();
          }
        }}
      >
        <div className="ta-board">
          <div className="ta-months" style={gridColsStyle} aria-hidden="true">
            {view.months.map((m) => (
              <span
                key={`${m.weekIndex}-${m.label}`}
                className="ta-month-label"
                style={{ gridColumnStart: m.weekIndex + 1 }}
              >
                {m.label}
              </span>
            ))}
          </div>

          <div
            ref={gridRef}
            className="ta-grid"
            style={gridColsStyle}
            role="grid"
            aria-label="过去一年每日 Token 消耗热力图"
          >
            {view.weeks.map((week, wIdx) => (
              <div key={week[0]?.date ?? wIdx} className="ta-week" role="row">
                {week.map((cell, rIdx) => {
                  const isActive = Boolean(tipState?.visible && tipState.cell.date === cell.date);
                  const isDim = shownLevel !== null && cell.level !== shownLevel;
                  return (
                    <button
                      key={cell.date}
                      type="button"
                      className="ta-cell"
                      data-date={cell.date}
                      data-col={wIdx}
                      data-row={rIdx}
                      data-level={cell.level}
                      data-in-range={cell.inRange ? 'true' : 'false'}
                      data-active={isActive ? 'true' : 'false'}
                      data-dim={isDim ? 'true' : 'false'}
                      tabIndex={cell.inRange && cell.tokens > 0 ? 0 : -1}
                      aria-label={
                        cell.tokens > 0
                          ? `${cell.date}：消耗 ${formatCompactTokens(cell.tokens)} tokens`
                          : `${cell.date}：无记录`
                      }
                      onPointerEnter={(e) => {
                        if (cell.inRange && e.pointerType === 'mouse') {
                          previewCell(cell, e.currentTarget);
                        }
                      }}
                      onFocus={(e) => {
                        if (cell.inRange && e.currentTarget.matches(':focus-visible')) {
                          previewCell(cell, e.currentTarget, true);
                        }
                      }}
                      onClick={(e) => {
                        if (cell.inRange) pinCell(cell, e.currentTarget);
                      }}
                    />
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 3. 底部核心摘要（高帧率逐帧数值滚动） + Less ■■■■■ More 琥珀图例 */}
      <div className="ta-footer">
        <p className="ta-summary">
          <span>
            <AnimatedNumber
              value={view.totalTokens}
              format={formatCompactTokens}
              className="ta-num"
            />{' '}
            tokens
          </span>
          <span className="ta-sep" aria-hidden="true">
            ·
          </span>
          <span>
            <AnimatedNumber value={view.activeDays} format={fmtInt} className="ta-num" /> 活跃天
          </span>
          {data.longestStreak > 0 && (
            <>
              <span className="ta-sep" aria-hidden="true">
                ·
              </span>
              <span>
                最长连击{' '}
                <AnimatedNumber value={view.longestStreak} format={fmtInt} className="ta-num" /> 天
              </span>
            </>
          )}
        </p>

        <div
          className="ta-legend"
          aria-label="热力色阶图例（悬停可高亮对应档位）"
          onMouseLeave={() => setHoverLevel(null)}
        >
          <span>Less</span>
          <span className="ta-legend-swatches">
            {([0, 1, 2, 3, 4] as const).map((lv) => (
              <button
                key={lv}
                type="button"
                className="ta-swatch"
                data-level={lv}
                aria-pressed={lockedLevel === lv}
                data-selected={shownLevel === lv ? 'true' : 'false'}
                aria-label={`高亮热力等级 ${lv}`}
                onPointerEnter={(e) => {
                  if (e.pointerType === 'mouse') setHoverLevel(lv);
                }}
                onFocus={(e) => {
                  if (e.currentTarget.matches(':focus-visible')) setHoverLevel(lv);
                }}
                onBlur={() => setHoverLevel(null)}
                onClick={() => {
                  setHoverLevel(null);
                  setLockedLevel((curr) => (curr === lv ? null : lv));
                }}
              />
            ))}
          </span>
          <span>More</span>
        </div>
      </div>

      {/* 4. 固定 4 槽位丝滑模型占比条 + 缓存命中率与单日峰值 */}
      {view.topModels.length > 0 && (
        <div className="ta-insights">
          <ModelBar models={view.topModels} />

          <div className="ta-insights-meta">
            <div className="ta-model-legend">
              {view.topModels.slice(0, 3).map((m, slotIdx) => (
                <span key={slotIdx} className="ta-model-item">
                  <span className="ta-model-dot" data-slot={slotIdx} aria-hidden="true" />
                  <ModelName name={m.model} className="ta-model-name" />
                  <AnimatedNumber value={m.percentage} format={fmtPct} duration={500} />
                </span>
              ))}
            </div>

            <div className="ta-pills-right">
              {view.cacheHitRate > 0 && (
                <span title="Cache Read 占输入上下文比例">
                  缓存{' '}
                  <AnimatedNumber
                    value={view.cacheHitRate}
                    format={fmtPct}
                    duration={500}
                    className="ta-pill-accent"
                  />
                </span>
              )}
              {view.peakDay && (
                <span title={`单日峰值：${view.peakDay.date}`}>
                  峰值{' '}
                  <AnimatedNumber
                    value={view.peakDay.tokens}
                    format={formatCompactTokens}
                    duration={500}
                    className="ta-num"
                  />
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 5. 单层直驱毛玻璃单日详情浮层（阻尼滑行跟随 + 柔光渐显 + 内部数值滚动） */}
      {tipState && (
        <div
          ref={tipCardRef}
          className="ta-tooltip"
          data-below={tipState.placeBelow ? 'true' : 'false'}
          data-pinned={tipState.pinned ? 'true' : 'false'}
          data-visible={tipState.visible ? 'true' : 'false'}
          role={tipState.pinned ? 'dialog' : 'tooltip'}
          aria-label={`${tipState.cell.date} Token 消耗详情`}
          onPointerEnter={() => {
            if (!tipState.pinned) clearHoverTimers();
          }}
          onPointerLeave={() => {
            if (!tipState.pinned) scheduleHoverDismiss();
          }}
        >
          <div className="ta-tip-head">
            <span className="ta-tip-date">{formatDateCn(tipState.cell.date)}</span>
            {tipState.pinned && (
              <button
                type="button"
                className="ta-tip-close"
                onClick={() => {
                  cellAnchorElRef.current?.focus();
                  dismissTooltip();
                }}
              >
                关闭
              </button>
            )}
          </div>

          {activeDetails && activeDetails.tokens > 0 ? (
            <>
              <div className="ta-tip-metric">
                <AnimatedNumber
                  value={activeDetails.tokens}
                  format={fmtTipTokens}
                  duration={320}
                  className="ta-tip-tokens"
                />
                {activeDetails.messages > 0 && (
                  <AnimatedNumber
                    value={activeDetails.messages}
                    format={fmtTipMsgs}
                    duration={320}
                    className="ta-tip-msgs"
                  />
                )}
              </div>

              <div className="ta-tip-breakdown">
                {activeDetails.breakdown.cacheRead > 0 && (
                  <span>
                    缓存读 <strong>{formatCompactTokens(activeDetails.breakdown.cacheRead)}</strong>
                  </span>
                )}
                {activeDetails.breakdown.input > 0 && (
                  <span>
                    输入 <strong>{formatCompactTokens(activeDetails.breakdown.input)}</strong>
                  </span>
                )}
                {activeDetails.breakdown.output > 0 && (
                  <span>
                    输出 <strong>{formatCompactTokens(activeDetails.breakdown.output)}</strong>
                  </span>
                )}
                {activeDetails.breakdown.cacheWrite > 0 && (
                  <span>
                    缓存写 <strong>{formatCompactTokens(activeDetails.breakdown.cacheWrite)}</strong>
                  </span>
                )}
                {activeDetails.breakdown.reasoning > 0 && (
                  <span>
                    推理 <strong>{formatCompactTokens(activeDetails.breakdown.reasoning)}</strong>
                  </span>
                )}
              </div>

              {activeDetails.models.length > 0 && (
                <div className="ta-tip-models">
                  {activeDetails.models.map((item) => (
                    <div key={`${item.clientLabel}-${item.model}`} className="ta-tip-model-row">
                      <span className="ta-tip-model-left">
                        <span className="ta-tip-client-tag">{item.clientLabel}</span>
                        <span className="ta-tip-model-name">{item.model}</span>
                      </span>
                      <span className="ta-tip-model-val">{formatCompactTokens(item.tokens)}</span>
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : (
            <div className="ta-tip-metric">
              <span className="ta-tip-msgs">
                {selectedClient === 'all'
                  ? '当日暂无 Token 消耗记录'
                  : `当日无 ${formatClientName(selectedClient)} 记录`}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
