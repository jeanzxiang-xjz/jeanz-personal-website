import { useCallback, useEffect, useId, useRef, useState } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';
import {
  ALL_COMMANDS,
  CAREER_MODELS,
  CLAUDE_CODE_MASCOT_BODY,
  CLAUDE_CODE_MASCOT_EYES,
  CLAUDE_CODE_MASCOT_SIZE,
  CLAUDE_CODE_MODE_ORDER,
  CLAUDE_CODE_MODES,
  CLAUDE_CODE_RESULT_GLYPH,
  CLAUDE_CODE_SPINNER_FRAMES,
  CLAUDE_CODE_SPINNER_INTERVAL_MS,
  CLAUDE_CODE_TIMING,
  buildAnswerWithHook,
  buildCustomFallbackAnswer,
  filterSlashCommands,
  findReplyForInput,
  suggestClosestCommand,
  terminalProfile as profile,
  type ClaudeCodeMode,
  type ScriptedReply,
  type TodoSpec,
  type ToolCallSpec,
} from '../data/terminalProfile';
import './intro-terminal.css';

/* ---------- 1. Notra 1:1 像素 Mascot（SVG Mask 镂空双目，自适应任意底色） ---------- */
function ClaudeCodeLogo({ size = 66 }: { size?: number }) {
  const maskId = useId();
  const { width, height } = CLAUDE_CODE_MASCOT_SIZE;
  return (
    <svg
      aria-hidden="true"
      className="cc-mascot"
      fill="currentColor"
      width={size}
      height={(size * height) / width}
      viewBox={`0 0 ${width} ${height}`}
      shapeRendering="crispEdges"
    >
      <mask id={maskId}>
        {CLAUDE_CODE_MASCOT_BODY.map(([x, y, w, h]) => (
          <rect key={`b-${x}-${y}`} x={x} y={y} width={w} height={h} fill="white" />
        ))}
        {CLAUDE_CODE_MASCOT_EYES.map(([x, y, w, h]) => (
          <rect key={`e-${x}-${y}`} x={x} y={y} width={w} height={h} fill="black" />
        ))}
      </mask>
      <rect width={width} height={height} mask={`url(#${maskId})`} />
    </svg>
  );
}

/* ---------- 2. 终端原味 Markdown 渲染（统一等宽字号与字符网格对齐，还原 Claude Code 默认样貌） ---------- */
const INLINE_TOKEN = /(`[^`]+`|\*\*[^*]+\*\*|https?:\/\/[^\s，。！？；、()（）"'>]+)/g;
const STREAM_TOKEN =
  /(#{1,3}\s+[^\n]+|\d+\.\s+\*\*[^*]+\*\*|[-•]\s+\*\*[^*]+\*\*|\d+\.\s+|[-•]\s+|\*\*[^*]+\*\*|`[^`]+`|https?:\/\/[^\s，。！？；、()（）"'>]+|\n+|[，。！？；、：,.!?;]|[^*`\n，。！？；、：,.!?;]{1,3})/g;

function renderInline(text: string): ReactNode[] {
  let offset = 0;
  return text.split(INLINE_TOKEN).map((part) => {
    const key = `${offset}-${part}`;
    offset += part.length;
    if (part.length > 2 && part.startsWith('`') && part.endsWith('`')) {
      return (
        <code key={key} className="cc-inline-code">
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.length > 4 && part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={key} className="cc-strong">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (/^https?:\/\//.test(part)) {
      return (
        <a
          key={key}
          href={part}
          target="_blank"
          rel="noopener noreferrer"
          className="cc-action-link"
        >
          {part}
        </a>
      );
    }
    return part;
  });
}

function matchListLine(line: string): { marker: string; content: string } | null {
  const numMatch = line.match(/^(\d+\.)\s+(.+)$/);
  if (numMatch) {
    return { marker: numMatch[1], content: numMatch[2] };
  }
  const bulletMatch = line.match(/^([-•])\s+(.+)$/);
  if (bulletMatch) {
    return { marker: bulletMatch[1], content: bulletMatch[2] };
  }
  return null;
}

function renderAnswerBlocks(text: string): ReactNode[] {
  const blocks = text.split(/\n{2,}/).filter((b) => b.trim().length > 0);
  const nodes: ReactNode[] = [];

  blocks.forEach((rawBlock, bIdx) => {
    const lines = rawBlock.split('\n');
    let idx = 0;

    while (idx < lines.length) {
      const line = lines[idx];
      const trimmed = line.trim();
      if (!trimmed) {
        idx += 1;
        continue;
      }

      // 1. Markdown 标题（# / ## / ###）：与真实 Claude Code 一致，同字号等宽加粗，无装饰分割线
      const headingMatch = trimmed.match(/^#{1,3}\s+(.+)$/);
      if (headingMatch) {
        nodes.push(
          <p key={`h-${bIdx}-${idx}`} className="cc-ans-heading">
            {renderInline(headingMatch[1])}
          </p>,
        );
        idx += 1;
        continue;
      }

      // 2. 有序 / 无序列表（按终端 ch 字符网格悬挂缩进，支持列表项内多行延续）
      if (matchListLine(trimmed)) {
        const listItems: { marker: string; lines: string[] }[] = [];
        while (idx < lines.length) {
          const cur = lines[idx].trim();
          const matched = matchListLine(cur);
          if (!matched) break;
          const itemLines = [matched.content];
          idx += 1;
          while (idx < lines.length) {
            const next = lines[idx].trim();
            if (!next || matchListLine(next) || /^#{1,3}\s+/.test(next)) break;
            itemLines.push(next);
            idx += 1;
          }
          listItems.push({ marker: matched.marker, lines: itemLines });
        }
        nodes.push(
          <div key={`list-${bIdx}-${idx}`} className="cc-ans-list">
            {listItems.map((item, lIdx) => (
              <div
                key={`li-${lIdx}`}
                className="cc-ans-list-row"
                style={{ gridTemplateColumns: `${item.marker.length + 1}ch minmax(0, 1fr)` }}
              >
                <span className="cc-ans-list-marker" aria-hidden="true">
                  {item.marker}
                </span>
                <div className="cc-ans-list-body">
                  {item.lines.map((ln, lnIdx) => (
                    <p key={`ln-${lnIdx}`} className="cc-ans-p">
                      {renderInline(ln)}
                    </p>
                  ))}
                </div>
              </div>
            ))}
          </div>,
        );
        continue;
      }

      // 3. 普通段落行
      nodes.push(
        <p key={`p-${bIdx}-${idx}`} className="cc-ans-p">
          {renderInline(line)}
        </p>,
      );
      idx += 1;
    }
  });

  return nodes;
}

/* ---------- 3. Notra 6 帧往复旋转星芒 Spinner ---------- */
const FRAME_CYCLE = [
  ...CLAUDE_CODE_SPINNER_FRAMES,
  ...CLAUDE_CODE_SPINNER_FRAMES.slice(1, -1).reverse(),
];

function useSpinnerFrame(paused: boolean) {
  const [frame, setFrame] = useState(0);
  useEffect(() => {
    if (paused || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const id = window.setInterval(() => {
      setFrame((c) => (c + 1) % FRAME_CYCLE.length);
    }, CLAUDE_CODE_SPINNER_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [paused]);
  return FRAME_CYCLE[frame];
}

function ClaudeCodeSpinner({
  verb,
  elapsed,
  tokens,
  status,
  tip,
}: {
  verb: string;
  elapsed: number;
  tokens: number;
  status: 'working' | 'streaming';
  tip?: string;
}) {
  const glyph = useSpinnerFrame(false);
  const meta = [
    `${elapsed}s`,
    tokens > 0 ? `↓ ${tokens.toLocaleString('en-US')} tokens` : undefined,
    status === 'working' ? 'thinking' : undefined,
    'esc to interrupt',
  ].filter(Boolean);

  return (
    <div className="cc-spinner" role="status">
      <p className="cc-row">
        <span aria-hidden="true" className="cc-accent">
          {glyph}
        </span>
        <span className="cc-min-w-0">
          <span className="cc-accent">{verb}…</span>
          {meta.length > 0 && <span className="cc-muted"> ({meta.join(' · ')})</span>}
        </span>
      </p>
      {tip && (
        <p className="cc-result-row cc-muted">
          <span aria-hidden="true">{CLAUDE_CODE_RESULT_GLYPH}</span>
          <span className="cc-min-w-0">{renderInline(tip)}</span>
        </p>
      )}
    </div>
  );
}

/* ---------- 4. 可折叠 Tool Call 行（默认仅一行摘要，点击展开底层详情） ---------- */
type LiveToolCall = ToolCallSpec & { status: 'pending' | 'success' };

function ClaudeCodeToolCall({ item }: { item: LiveToolCall }) {
  const [open, setOpen] = useState(false);
  const isPending = item.status === 'pending';
  const hasDetail = !isPending && Boolean(item.detail);

  return (
    <div className="cc-tool-call" data-status={item.status}>
      <p className="cc-row">
        <span
          aria-hidden="true"
          className={isPending ? 'cc-dot-pending' : 'cc-dot-success'}
        >
          ●
        </span>
        <span className="cc-min-w-0">
          <span className="cc-strong">{item.tool}</span>
          {item.arg !== undefined && <span>({item.arg})</span>}
        </span>
      </p>

      {hasDetail ? (
        <button
          type="button"
          className="cc-tool-trigger cc-result-row"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
        >
          <span aria-hidden="true">{CLAUDE_CODE_RESULT_GLYPH}</span>
          <span className="cc-min-w-0">
            {item.result}{' '}
            <span className="cc-expand-hint">
              {open ? '(click to collapse)' : '(click to expand)'}
            </span>
          </span>
        </button>
      ) : (
        <p className="cc-result-row cc-muted">
          <span aria-hidden="true">{CLAUDE_CODE_RESULT_GLYPH}</span>
          <span className="cc-min-w-0">{isPending ? 'Running…' : item.result}</span>
        </p>
      )}

      {hasDetail && open && (
        <pre className="cc-tool-detail">{item.detail}</pre>
      )}
    </div>
  );
}

/* ---------- 5. Todo List 组件 ---------- */
function ClaudeCodeTodoList({ todos }: { todos: TodoSpec[] }) {
  return (
    <div className="cc-todos">
      <p className="cc-row">
        <span aria-hidden="true" className="cc-dot-success">
          ●
        </span>
        <span className="cc-strong">Update Todos</span>
      </p>
      <ul className="cc-todo-list">
        {todos.map((todo, idx) => (
          <li key={todo.label} className="cc-todo-row" data-status={todo.status}>
            <span aria-hidden="true" className="cc-muted">
              {idx === 0 ? CLAUDE_CODE_RESULT_GLYPH : ''}
            </span>
            <span aria-hidden="true" className={todo.status === 'done' ? 'cc-muted' : ''}>
              {todo.status === 'done' ? '☒' : '☐'}
            </span>
            <span className={todo.status === 'done' ? 'cc-todo-done' : 'cc-strong'}>
              {todo.label}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ---------- 6. 回合类型定义 ---------- */
type ChatTurn =
  | {
      id: string;
      kind: 'agent';
      replyKey?: string;
      prompt: string;
      status: 'working' | 'streaming' | 'done' | 'interrupted';
      spinnerVerb: string;
      summaryVerb: string;
      tip: string;
      todos?: TodoSpec[];
      commands: LiveToolCall[];
      answer: string;
      link?: { label: string; href: string };
      summary?: { duration: string; doneAt: string; verb: string };
    }
  | {
      id: string;
      kind: 'help';
      prompt: string;
    }
  | {
      id: string;
      kind: 'model';
      prompt: string;
    }
  | {
      id: string;
      kind: 'not-found';
      prompt: string;
      suggestion: string | null;
    }
  | {
      id: string;
      kind: 'easter-egg';
      prompt: string;
      message: string;
    };

const wait = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

const formatClock = (d: Date) =>
  d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

export default function IntroTerminal() {
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [modelIdx, setModelIdx] = useState(0);
  const [mode, setMode] = useState<ClaudeCodeMode>('bypass');
  const [input, setInput] = useState('');
  const [focused, setFocused] = useState(false);
  const [acOpen, setAcOpen] = useState(false);
  const [acIndex, setAcIndex] = useState(0);

  // 正在运行的 Agent 回合状态
  const [activeId, setActiveId] = useState<string | null>(null);
  const [startedAt, setStartedAt] = useState(0);
  const [now, setNow] = useState(0);
  const [streamedChars, setStreamedChars] = useState(0);

  // 命令历史记录（支持 ↑/↓ 回溯）
  const historyRef = useRef<string[]>([]);
  const historyCursorRef = useRef<number>(-1);
  const draftBeforeHistoryRef = useRef<string>('');

  const runRef = useRef(0);
  const activeIdRef = useRef<string | null>(null);
  const turnsRef = useRef<ChatTurn[]>(turns);
  turnsRef.current = turns;
  const justFinishedIdRef = useRef<string | null>(null);
  const typingSimRef = useRef(false);
  const userInteractedRef = useRef(false);
  const autoTypingRef = useRef(false);
  const executeInputRef = useRef<(rawText?: string, fromAuto?: boolean) => void>(() => {});
  const viewportRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const followRef = useRef(true);

  const currentModel = CAREER_MODELS[modelIdx] ?? CAREER_MODELS[0];
  const busy = activeId !== null;
  const elapsed = busy ? Math.max(1, Math.floor((now - startedAt) / 1000)) : 0;
  const tokens = Math.round(streamedChars / 3.5);
  const activeTurn = busy
    ? (turns.find((t) => t.id === activeId && t.kind === 'agent') as
        | Extract<ChatTurn, { kind: 'agent' }>
        | undefined)
    : undefined;

  const matchingCommands = acOpen ? filterSlashCommands(input) : [];

  // 计时器每秒刷新一次 elapsed
  useEffect(() => {
    if (!activeId) return;
    const timer = window.setInterval(() => setNow(Date.now()), CLAUDE_CODE_TIMING.tickMs);
    return () => window.clearInterval(timer);
  }, [activeId]);

  // 组件卸载时中止异步循环并复位运行态引用
  useEffect(() => {
    return () => {
      runRef.current += 1;
      activeIdRef.current = null;
      typingSimRef.current = false;
      autoTypingRef.current = false;
    };
  }, []);

  // 自动滚动到底部（当用户未手动上滚时）
  const scrollToBottom = useCallback(() => {
    if (!followRef.current || !viewportRef.current) return;
    viewportRef.current.scrollTop = viewportRef.current.scrollHeight;
  }, []);

  useEffect(() => {
    scrollToBottom();
    const finishedId = justFinishedIdRef.current;
    if (finishedId && viewportRef.current && followRef.current) {
      justFinishedIdRef.current = null;
      const vp = viewportRef.current;
      const msg = vp.querySelector<HTMLElement>(`[data-turn-id="${finishedId}"] .cc-message-assistant`);
      if (msg) {
        const vpRect = vp.getBoundingClientRect();
        const msgRect = msg.getBoundingClientRect();
        if (msgRect.top < vpRect.top + 8) {
          vp.scrollTop += msgRect.top - vpRect.top - 12;
        }
      }
    }
  }, [turns, busy, acOpen, scrollToBottom]);

  const patchTurn = useCallback(
    (id: string, updater: (prev: Extract<ChatTurn, { kind: 'agent' }>) => Partial<Extract<ChatTurn, { kind: 'agent' }>>) => {
      setTurns((list) =>
        list.map((t) => (t.id === id && t.kind === 'agent' ? { ...t, ...updater(t) } : t)),
      );
    },
    [],
  );

  const stopActiveTurn = useCallback(() => {
    const id = activeIdRef.current;
    if (!id) return;
    runRef.current += 1;
    patchTurn(id, (t) => ({
      commands: t.commands.filter((c) => c.status !== 'pending'),
      status: 'interrupted',
    }));
    activeIdRef.current = null;
    setActiveId(null);
  }, [patchTurn]);

  const runAgentReply = useCallback(
    async (promptText: string, reply: ScriptedReply) => {
      if (activeIdRef.current) return;
      const run = runRef.current + 1;
      runRef.current = run;
      const alive = () => runRef.current === run;
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const delay = (ms: number) =>
        wait(reduced ? Math.min(ms, CLAUDE_CODE_TIMING.reducedMaxMs) : ms);

      const start = Date.now();
      const id = `turn-${start}-${run}`;
      activeIdRef.current = id;
      setActiveId(id);
      setStartedAt(start);
      setNow(start);
      setStreamedChars(0);
      followRef.current = true;

      const initialTurn: Extract<ChatTurn, { kind: 'agent' }> = {
        id,
        kind: 'agent',
        replyKey: reply.key,
        prompt: promptText,
        status: 'working',
        spinnerVerb: reply.spinnerVerb,
        summaryVerb: reply.summaryVerb,
        tip: reply.tip,
        todos: reply.todos,
        commands: [],
        answer: '',
        link: reply.link,
      };

      setTurns((current) => [...current, initialTurn]);

      // Stage 1: Thinking Spinner (~1.05s)
      await delay(CLAUDE_CODE_TIMING.thinkMs);
      if (!alive()) return;

      // Stage 2: Sequential Tool Calls (~0.82s per tool)
      for (let i = 0; i < reply.commands.length; i++) {
        const cmd = reply.commands[i];
        const cmdId = `${id}-cmd-${i}`;
        patchTurn(id, (t) => ({
          commands: [...t.commands, { ...cmd, id: cmdId, status: 'pending' }],
        }));
        await delay(CLAUDE_CODE_TIMING.toolMs);
        if (!alive()) return;
        patchTurn(id, (t) => ({
          commands: t.commands.map((c) => (c.id === cmdId ? { ...c, status: 'success' } : c)),
        }));
      }

      if (!alive()) return;
      patchTurn(id, () => ({ status: 'streaming' }));

      // Stage 3: Natural Phrase/Token Streaming with punctuation pause
      if (reduced) {
        patchTurn(id, () => ({ answer: reply.answer }));
      } else {
        // 将小标题、特性标题、加粗与代码片段作为整体切分，避免流式过程中闪烁裸露语法
        const tokensList = reply.answer.match(STREAM_TOKEN) ?? [reply.answer];
        let acc = '';
        for (const chunk of tokensList) {
          if (!alive()) return;
          acc += chunk;
          const snapshot = acc;
          patchTurn(id, () => ({ answer: snapshot }));
          setStreamedChars(snapshot.length);
          const isPunct = /^[，。！？；\n]$/.test(chunk);
          await delay(isPunct ? CLAUDE_CODE_TIMING.punctuationPauseMs : CLAUDE_CODE_TIMING.chunkMs);
        }
      }

      if (!alive()) return;
      const seconds = Math.max(1, Math.round((Date.now() - start) / 1000));
      patchTurn(id, () => ({
        status: 'done',
        summary: {
          verb: reply.summaryVerb,
          duration: `${seconds}s`,
          doneAt: formatClock(new Date()),
        },
      }));
      justFinishedIdRef.current = id;
      activeIdRef.current = null;
      setActiveId(null);
    },
    [patchTurn],
  );

  const executeInput = useCallback(
    (rawText?: string, fromAuto = false) => {
      const text = (rawText ?? input).trim();
      if (!text || busy) return;
      if (!fromAuto) {
        userInteractedRef.current = true;
      }

      setAcOpen(false);
      setAcIndex(0);
      setInput('');
      followRef.current = true;

      // 记录到命令历史
      historyRef.current.push(text);
      historyCursorRef.current = -1;

      const lower = text.toLowerCase();

      // 1. 系统与彩蛋命令处理
      if (lower === '/clear' || lower === '/cls' || lower === 'clear') {
        setTurns([]);
        return;
      }

      if (lower === '/help' || lower === '/h' || lower === '/?' || lower === '?') {
        setTurns((list) => [...list, { id: `help-${Date.now()}`, kind: 'help', prompt: text }]);
        return;
      }

      if (lower === '/model' || lower === '/models' || lower === '/roles') {
        setTurns((list) => [...list, { id: `mod-${Date.now()}`, kind: 'model', prompt: text }]);
        return;
      }

      if (lower === 'sudo hire jeanz' || lower === 'sudo hire') {
        setTurns((list) => [
          ...list,
          {
            id: `egg-${Date.now()}`,
            kind: 'easter-egg',
            prompt: text,
            message:
              'Permission granted ✔ — Offer channel unlocked! 输入 `/contact` 或直接点击首屏左侧「联系我」发送消息。',
          },
        ]);
        return;
      }

      // 收集本轮前已完整阅读过的指令 key，避免重复提示
      const visitedKeys = new Set<string>();
      for (const t of turnsRef.current) {
        if (t.kind === 'agent' && t.replyKey && t.status === 'done') {
          visitedKeys.add(t.replyKey);
        }
      }

      // 2. 匹配预设话题或自然语言关键词
      const reply = findReplyForInput(text);
      if (reply) {
        void runAgentReply(text, {
          ...reply,
          answer: buildAnswerWithHook(reply, visitedKeys),
        });
        return;
      }

      // 3. 如果是未知斜杠命令，给出 Levenshtein 编辑距离纠错建议
      if (text.startsWith('/')) {
        const suggestion = suggestClosestCommand(text);
        setTurns((list) => [
          ...list,
          {
            id: `nf-${Date.now()}`,
            kind: 'not-found',
            prompt: text,
            suggestion,
          },
        ]);
        return;
      }

      // 4. 任意自由提问：走通用的 Agent 检索与回答回合
      const fallbackReply: ScriptedReply = {
        key: 'custom',
        command: text,
        aliases: [],
        description: '',
        category: 'profile',
        spinnerVerb: 'Thinking',
        summaryVerb: 'Cogitated',
        tip: 'Tip: Type `/help` to see all structured commands',
        commands: [
          {
            id: 'search-custom',
            tool: 'Search',
            arg: `query: "${text.slice(0, 28)}", path: profile/`,
            result: 'Matched 3 profile sections',
            detail:
              'profile/about.md             (8年后端与系统架构 · 独立全栈 AI 开发者)\n' +
              'profile/career-highlights.md (国家电网 800万日活网关 · 支付宝万级并发底座)\n' +
              'projects/my-cfo-agent        (开源私人财务智能体 · 本地 OCR + 规则幂等入库)',
          },
        ],
        answer: buildCustomFallbackAnswer(text, visitedKeys),
        link: { label: '直接给 Jeanz 发消息', href: '/#contact' },
        keywords: [],
      };
      void runAgentReply(text, fallbackReply);
    },
    [busy, input, runAgentReply],
  );

  executeInputRef.current = executeInput;

  // 首次进入首页时自动演示执行 /about，提示访客终端可交互（不抢占输入框焦点）
  useEffect(() => {
    let cancelled = false;
    const autoRunAbout = async () => {
      if (
        userInteractedRef.current ||
        turnsRef.current.length > 0 ||
        activeIdRef.current ||
        typingSimRef.current
      ) {
        return;
      }

      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        executeInputRef.current('/about', true);
        return;
      }

      await wait(450);
      if (
        cancelled ||
        userInteractedRef.current ||
        turnsRef.current.length > 0 ||
        activeIdRef.current ||
        typingSimRef.current
      ) {
        return;
      }

      typingSimRef.current = true;
      autoTypingRef.current = true;
      const cmd = '/about';
      for (let i = 1; i <= cmd.length; i++) {
        setInput(cmd.slice(0, i));
        await wait(CLAUDE_CODE_TIMING.typeCharMs);
        if (cancelled || userInteractedRef.current) return;
      }
      await wait(150);
      if (cancelled || userInteractedRef.current) return;

      autoTypingRef.current = false;
      typingSimRef.current = false;
      executeInputRef.current(cmd, true);
    };

    void autoRunAbout();
    return () => {
      cancelled = true;
      if (autoTypingRef.current) {
        autoTypingRef.current = false;
        typingSimRef.current = false;
      }
    };
  }, []);

  /** 点击命令时，模拟真人键盘逐字敲入输入框并自动回车，兼具真实感与零门槛 */
  const simulateTypeAndRun = useCallback(
    async (cmd: string) => {
      if (busy) return;
      userInteractedRef.current = true;
      if (autoTypingRef.current) {
        autoTypingRef.current = false;
        typingSimRef.current = false;
      }
      if (typingSimRef.current) return;
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reduced) {
        executeInput(cmd);
        return;
      }
      typingSimRef.current = true;
      setAcOpen(false);
      inputRef.current?.focus();
      setFocused(true);

      for (let i = 1; i <= cmd.length; i++) {
        setInput(cmd.slice(0, i));
        await wait(CLAUDE_CODE_TIMING.typeCharMs);
      }
      await wait(150);
      typingSimRef.current = false;
      executeInput(cmd);
    },
    [busy, executeInput],
  );

  const handleInputChange = (val: string) => {
    userInteractedRef.current = true;
    setInput(val);
    historyCursorRef.current = -1;
    if (val.startsWith('/')) {
      const matches = filterSlashCommands(val);
      setAcOpen(matches.length > 0);
      setAcIndex(0);
    } else {
      setAcOpen(false);
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    // Shift + Tab 循环切换底部 Claude Code 模式
    if (e.key === 'Tab' && e.shiftKey) {
      e.preventDefault();
      setMode((curr) => {
        const idx = CLAUDE_CODE_MODE_ORDER.indexOf(curr);
        return CLAUDE_CODE_MODE_ORDER[(idx + 1) % CLAUDE_CODE_MODE_ORDER.length];
      });
      return;
    }

    // 运行中按 Esc 中断回合
    if (e.key === 'Escape') {
      if (busy) {
        e.preventDefault();
        stopActiveTurn();
        return;
      }
      if (acOpen) {
        e.preventDefault();
        setAcOpen(false);
        return;
      }
    }

    // 空输入时按 ? 键直接输出 /help
    if (e.key === '?' && input === '' && !busy) {
      e.preventDefault();
      executeInput('/help');
      return;
    }

    // Tab 键自动补全斜杠命令
    if (e.key === 'Tab' && !e.shiftKey && acOpen && matchingCommands.length > 0) {
      e.preventDefault();
      const target = matchingCommands[acIndex] ?? matchingCommands[0];
      if (target) {
        setInput(target.name);
        setAcOpen(false);
      }
      return;
    }

    // 上方向键：命令补全导航 或 历史命令回溯
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (acOpen && matchingCommands.length > 0) {
        setAcIndex((i) => (i - 1 + matchingCommands.length) % matchingCommands.length);
        return;
      }
      const hist = historyRef.current;
      if (hist.length === 0) return;
      if (historyCursorRef.current === -1) {
        draftBeforeHistoryRef.current = input;
        historyCursorRef.current = hist.length - 1;
      } else if (historyCursorRef.current > 0) {
        historyCursorRef.current -= 1;
      }
      setInput(hist[historyCursorRef.current] ?? '');
      return;
    }

    // 下方向键：命令补全导航 或 历史命令回溯
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (acOpen && matchingCommands.length > 0) {
        setAcIndex((i) => (i + 1) % matchingCommands.length);
        return;
      }
      const hist = historyRef.current;
      if (historyCursorRef.current === -1) return;
      if (historyCursorRef.current < hist.length - 1) {
        historyCursorRef.current += 1;
        setInput(hist[historyCursorRef.current] ?? '');
      } else {
        historyCursorRef.current = -1;
        setInput(draftBeforeHistoryRef.current);
      }
      return;
    }

    // Enter 键：若补全菜单打开且当前正在输入斜杠前缀，则直接执行高亮命令
    if (e.key === 'Enter' && !e.shiftKey && acOpen && matchingCommands.length > 0) {
      e.preventDefault();
      const chosen = matchingCommands[acIndex] ?? matchingCommands[0];
      if (chosen) {
        executeInput(chosen.name);
      }
    }
  };

  const modeConfig = CLAUDE_CODE_MODES[mode];
  const isEmpty = input === '';

  return (
    <aside
      className="cc-terminal"
      aria-label="Claude Code 互动终端"
      onClick={(e) => {
        // 点击终端空白处时自动聚焦到底部命令输入框（不影响文本选中和按钮/链接点击）
        const target = e.target as HTMLElement;
        if (
          !target.closest('button, a, input, pre') &&
          window.getSelection()?.toString().length === 0
        ) {
          inputRef.current?.focus();
        }
      }}
    >
      {/* 1. Notra 1:1 极简 32px 顶部窗口栏（单色低饱和圆点 + 居中标题） */}
      <header className="cc-chrome">
        <div className="cc-traffic" aria-hidden="true">
          <span className="cc-traffic-dot" />
          <span className="cc-traffic-dot" />
          <span className="cc-traffic-dot" />
        </div>
        <div className="cc-chrome-title truncate">{profile.title}</div>
      </header>

      {/* 2. 终端滚动视口（2ch / 3ch 严格字符网格） */}
      <div
        ref={viewportRef}
        className="cc-viewport"
        tabIndex={0}
        aria-label="终端会话历史"
        onScroll={(e) => {
          const el = e.currentTarget;
          followRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
        }}
      >
        <div className="cc-content">
          {/* A. 静默初始欢迎头（Notra Header + Alfonso Starter Commands） */}
          <div className="cc-header">
            <div className="cc-header-top">
              <ClaudeCodeLogo size={68} />
              <div className="cc-header-meta">
                <p className="truncate">
                  <span className="cc-strong">Claude Code</span>{' '}
                  <span className="cc-muted">{profile.version}</span>
                </p>
                <p className="cc-muted truncate">
                  {currentModel.name} · {currentModel.tier}
                </p>
                <p className="cc-muted truncate">{profile.cwd}</p>
              </div>
            </div>

            <div className="cc-header-notices">
              <p>{renderInline(profile.whatsNew)}</p>
              {profile.hooks.map((hook) => (
                <p key={hook} className="cc-hook-row cc-muted">
                  <span aria-hidden="true">{CLAUDE_CODE_RESULT_GLYPH}</span>
                  <span>{hook}</span>
                </p>
              ))}

              {/* 引导用户敲击键盘（或点击自动模拟敲字）的命令清单 */}
              <div className="cc-starter-box">
                {profile.starterTips.map((item) => (
                  <div key={item.cmd} className="cc-starter-row">
                    <button
                      type="button"
                      className="cc-cmd-btn"
                      disabled={busy}
                      title={`点击模拟输入 ${item.cmd}`}
                      onClick={() => void simulateTypeAndRun(item.cmd)}
                    >
                      {item.cmd}
                    </button>
                    <span className="cc-muted">{item.desc}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* B. 追加式历史会话回合流 */}
          {turns.map((turn) => {
            if (turn.kind === 'agent') {
              return (
                <div key={turn.id} data-turn-id={turn.id} className="cc-turn">
                  {/* 用户消息行（带整行微灰底色） */}
                  <div className="cc-message cc-message-user">
                    <span aria-hidden="true" className="cc-user-prompt">
                      ❯
                    </span>
                    <div className="cc-min-w-0">{turn.prompt}</div>
                  </div>

                  {/* Todos（如有） */}
                  {turn.todos && turn.commands.length > 0 && (
                    <ClaudeCodeTodoList todos={turn.todos} />
                  )}

                  {/* 工具调用列表 */}
                  {turn.commands.map((cmd) => (
                    <ClaudeCodeToolCall key={cmd.id} item={cmd} />
                  ))}

                  {/* Assistant 回答流 */}
                  {turn.answer && (
                    <div className="cc-message cc-message-assistant">
                      <span aria-hidden="true" className="cc-strong">
                        ●
                      </span>
                      <div className="cc-assistant-body">
                        <div className="cc-answer-flow">{renderAnswerBlocks(turn.answer)}</div>
                        {turn.status === 'done' && turn.link && (
                          <div className="cc-turn-link-row">
                            <span aria-hidden="true" className="cc-muted">
                              {CLAUDE_CODE_RESULT_GLYPH}
                            </span>
                            <a
                              href={turn.link.href}
                              className="cc-action-link"
                              data-contact-open={
                                turn.link.href === '/#contact' || undefined
                              }
                            >
                              {turn.link.label} ↗
                            </a>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* 中断状态 */}
                  {turn.status === 'interrupted' && (
                    <p className="cc-result-row cc-muted" role="status">
                      <span aria-hidden="true">{CLAUDE_CODE_RESULT_GLYPH}</span>
                      <span>
                        <span className="cc-error">Interrupted</span> · What should Claude do
                        instead?
                      </span>
                    </p>
                  )}

                  {/* 完成总结行 */}
                  {turn.summary && (
                    <p className="cc-row cc-muted">
                      <span aria-hidden="true">✻</span>
                      <span>
                        {turn.summary.verb} for {turn.summary.duration} · done{' '}
                        {turn.summary.doneAt}
                      </span>
                    </p>
                  )}
                </div>
              );
            }

            if (turn.kind === 'help') {
              return (
                <div key={turn.id} className="cc-turn">
                  <div className="cc-message cc-message-user">
                    <span aria-hidden="true" className="cc-user-prompt">
                      ❯
                    </span>
                    <div>{turn.prompt}</div>
                  </div>
                  <div className="cc-cli-panel">
                    <p className="cc-strong">
                      Claude Code {profile.version} — Available commands:
                    </p>
                    <div className="cc-starter-box">
                      {ALL_COMMANDS.map((cmd) => (
                        <div key={cmd.name} className="cc-starter-row">
                          <button
                            type="button"
                            className="cc-cmd-btn"
                            disabled={busy}
                            onClick={() => void simulateTypeAndRun(cmd.name)}
                          >
                            {cmd.name}
                          </button>
                          <span className="cc-muted">{cmd.description}</span>
                        </div>
                      ))}
                    </div>
                    <p className="cc-muted">
                      Tip: You can also type any question in Chinese or English directly.
                    </p>
                  </div>
                </div>
              );
            }

            if (turn.kind === 'model') {
              return (
                <div key={turn.id} className="cc-turn">
                  <div className="cc-message cc-message-user">
                    <span aria-hidden="true" className="cc-user-prompt">
                      ❯
                    </span>
                    <div>{turn.prompt}</div>
                  </div>
                  <div className="cc-cli-panel">
                    <p className="cc-strong">Select career stage model (click to switch):</p>
                    <div className="cc-model-list">
                      {CAREER_MODELS.map((m, idx) => {
                        const isSelected = idx === modelIdx;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            className="cc-model-item"
                            data-selected={isSelected}
                            onClick={() => setModelIdx(idx)}
                          >
                            <span aria-hidden="true" className="cc-accent">
                              {isSelected ? '❯' : ' '}
                            </span>
                            <span className="cc-muted">{idx + 1}.</span>
                            <span className={isSelected ? 'cc-strong' : ''}>{m.name}</span>
                            {isSelected && <span className="cc-dot-success">✔</span>}
                            <span className="cc-muted">
                              ({m.period}) — {m.description}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            }

            if (turn.kind === 'easter-egg') {
              return (
                <div key={turn.id} className="cc-turn">
                  <div className="cc-message cc-message-user">
                    <span aria-hidden="true" className="cc-user-prompt">
                      ❯
                    </span>
                    <div>{turn.prompt}</div>
                  </div>
                  <div className="cc-message cc-message-assistant">
                    <span aria-hidden="true" className="cc-dot-success">
                      ●
                    </span>
                    <div>{renderInline(turn.message)}</div>
                  </div>
                </div>
              );
            }

            // not-found
            return (
              <div key={turn.id} className="cc-turn">
                <div className="cc-message cc-message-user">
                  <span aria-hidden="true" className="cc-user-prompt">
                    ❯
                  </span>
                  <div>{turn.prompt}</div>
                </div>
                <p className="cc-result-row">
                  <span aria-hidden="true" className="cc-muted">
                    {CLAUDE_CODE_RESULT_GLYPH}
                  </span>
                  <span>
                    <span className="cc-error">command not found: {turn.prompt}</span>
                    {turn.suggestion ? (
                      <span className="cc-muted">
                        {' '}
                        — Did you mean{' '}
                        <button
                          type="button"
                          className="cc-cmd-btn"
                          onClick={() => void simulateTypeAndRun(turn.suggestion!)}
                        >
                          {turn.suggestion}
                        </button>
                        ?
                      </span>
                    ) : (
                      <span className="cc-muted">
                        {' '}
                        — Type{' '}
                        <button
                          type="button"
                          className="cc-cmd-btn"
                          onClick={() => void simulateTypeAndRun('/help')}
                        >
                          /help
                        </button>{' '}
                        to list all commands.
                      </span>
                    )}
                  </span>
                </p>
              </div>
            );
          })}

          {/* C. 正在运行时的底部动态旋转星芒 Spinner */}
          {activeTurn && (
            <ClaudeCodeSpinner
              verb={activeTurn.spinnerVerb}
              elapsed={elapsed}
              tokens={tokens}
              status={activeTurn.status === 'working' ? 'working' : 'streaming'}
              tip={activeTurn.tip}
            />
          )}
        </div>
      </div>

      {/* 3. 底部固定 Prompt 区（Notra border-y 输入栏 + 1ch 反色块状光标 + 内联 / 补全） */}
      <div className="cc-footer">
        {/* 内联斜杠命令自动补全菜单 */}
        {acOpen && matchingCommands.length > 0 && (
          <div className="cc-autocomplete" role="listbox" aria-label="斜杠命令补全">
            {matchingCommands.slice(0, 7).map((cmd, idx) => {
              const active = idx === acIndex;
              return (
                <button
                  key={cmd.name}
                  type="button"
                  role="option"
                  aria-selected={active}
                  className="cc-ac-row"
                  data-active={active}
                  onMouseEnter={() => setAcIndex(idx)}
                  onClick={() => executeInput(cmd.name)}
                >
                  <span aria-hidden="true" className="cc-ac-arrow">
                    {active ? '❯' : ' '}
                  </span>
                  <span className="cc-ac-cmd">{cmd.name}</span>
                  <span className="cc-ac-desc truncate">{cmd.description}</span>
                </button>
              );
            })}
          </div>
        )}

        <form
          className="cc-prompt-form"
          onSubmit={(e) => {
            e.preventDefault();
            executeInput();
          }}
        >
          <div className="cc-prompt-rule">
            <span aria-hidden="true" className="cc-prompt-glyph">
              ❯
            </span>
            <span className="cc-input-wrap">
              <input
                ref={inputRef}
                type="text"
                value={input}
                disabled={busy}
                onFocus={() => {
                  if (autoTypingRef.current) {
                    userInteractedRef.current = true;
                    autoTypingRef.current = false;
                    typingSimRef.current = false;
                    setInput('');
                  }
                  setFocused(true);
                }}
                onBlur={() => setFocused(false)}
                onChange={(e) => handleInputChange(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder='Type "/" for commands, or ask anything about Jeanz…'
                aria-label="向 Claude Code 输入命令或提问"
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
                className={isEmpty ? 'cc-input cc-caret-hidden' : 'cc-input'}
              />
              {isEmpty && !busy && (
                <span
                  aria-hidden="true"
                  className={
                    focused
                      ? 'cc-block-cursor cc-block-cursor-blink'
                      : 'cc-block-cursor'
                  }
                />
              )}
            </span>
          </div>

          <div className="cc-status-line">
            <p className="cc-muted min-w-0">
              <button
                type="button"
                className={`cc-mode-btn cc-mode-${modeConfig.tone}`}
                onClick={() =>
                  setMode((curr) => {
                    const idx = CLAUDE_CODE_MODE_ORDER.indexOf(curr);
                    return CLAUDE_CODE_MODE_ORDER[
                      (idx + 1) % CLAUDE_CODE_MODE_ORDER.length
                    ];
                  })
                }
                title="点击或按 Shift+Tab 切换模式"
              >
                {modeConfig.label}
              </button>
              {modeConfig.cycles && (
                <span className="cc-status-hint"> (shift+tab to cycle)</span>
              )}
            </p>
            <p className="cc-status-right">
              <button
                type="button"
                className="cc-help-trigger"
                disabled={busy}
                onClick={() => executeInput('/help')}
              >
                ✦ /help
              </button>
              {turns.length > 0 && (
                <>
                  <span className="cc-muted"> · </span>
                  <button
                    type="button"
                    className="cc-help-trigger cc-muted"
                    disabled={busy}
                    onClick={() => executeInput('/clear')}
                  >
                    /clear
                  </button>
                </>
              )}
            </p>
          </div>
        </form>
      </div>
    </aside>
  );
}
