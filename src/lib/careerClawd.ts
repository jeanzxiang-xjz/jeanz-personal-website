// Source artwork: https://claude.dev/blog/the-work-after-you-open-a-pr/
// Frames sampled from the post mascot at its authored 12 fps.
// Each 55 × 37 tile is unique. Clip sequences retain the original held frames.
import clips from '../assets/clawd/clips.json';

type Clip = keyof typeof clips;
type Action = 'entrance' | 'walk' | 'look' | 'turn' | 'wave' | 'act' | 'kite';
const frameMs = 1000 / 12;
const gazeFrames = [[15, 12, 9], [18, 0, 6], [21, 21, 33], [24, 27, 30]];
const acts: [Clip, number][] = [
  ['thinking', 10], ['coffee', 10], ['laptop', 9], ['phone', 8], ['desktop', 7],
  ['notebook', 7], ['headphones', 6], ['watch', 6], ['turning', 6], ['sunglasses', 5],
  ['snooze', 4], ['lightbulb', 4], ['spark', 4], ['swaying', 3], ['juggling', 3],
  ['hulahoop', 3], ['bubble', 3], ['fishing', 2], ['watering', 2], ['berrypicking', 2],
  ['blooming', 2], ['rainbow', 2], ['rose', 2], ['heart', 2], ['arcade', 2],
  ['meditating', 2], ['excited', 1.5], ['jumpinghappy', 1.5], ['dancing', 1.5],
  ['confetti', 1], ['dancinghappy', 1], ['breakdancing', 0.7], ['confettihappy', 0.7],
];

function chooseAct(recent: Clip[]) {
  const pool = acts.filter(([name]) => !recent.includes(name));
  let roll = Math.random() * pool.reduce((sum, [, weight]) => sum + weight, 0);
  return (pool.find(([, weight]) => (roll -= weight) <= 0) ?? pool[0])[0];
}

export function mountCareerClawd(host: HTMLElement) {
  const track = host.querySelector<HTMLElement>('.clawd-track')!;
  const button = host.querySelector<HTMLButtonElement>('button')!;
  const pixels = host.querySelector<HTMLElement>('.clawd-pixels')!;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const listeners = new AbortController();
  const options = { signal: listeners.signal };

  let range = track.clientWidth;
  let x = range;
  let direction = -1;
  let action: Action = 'entrance';
  let clock = 0;
  let started = 0;
  let deadline = 0;
  let nextAct = 11000;
  let nextKite = 12000;
  let kiteFlown = false;
  let reelAt = Infinity;
  let waveEnds = Infinity;
  let hoverPointer: number | undefined;
  let pressedPointerType = '';
  let act: Clip = 'thinking';
  const recent: Clip[] = [];
  let pointer: { x: number; y: number } | undefined;
  let gaze = 0;
  let walkStep = 0;
  let visible = false;
  let raf = 0;
  let lastTick: number | undefined;
  let lastTile = -1;

  function pose(clip: Clip, frame: number, facing = direction) {
    const tile = clips[clip][frame];
    if (lastTile !== tile) {
      pixels.style.backgroundPosition = `${-(tile % 32) * 55}px ${-Math.floor(tile / 32) * 37}px`;
      lastTile = tile;
    }
    const side = facing < 0 ? 'left' : 'right';
    if (host.dataset.facing !== side) host.dataset.facing = side;
  }

  function place(dx = 0, dy = 0) {
    button.style.transform = `translate(${Math.round(x + dx)}px, ${Math.round(dy)}px)`;
  }

  function updateGaze() {
    if (!pointer || action !== 'look') return;
    const rect = button.getBoundingClientRect();
    const dx = pointer.x - (rect.left + rect.width / 2);
    const dy = pointer.y - (rect.bottom - 51);
    const length = Math.hypot(dx, dy) || 1;
    const col = dx < -0.28 * length ? 0 : dx > 0.28 * length ? 2 : 1;
    const row = Math.min(3, Math.floor((dy / length + 1) * 2));
    gaze = gazeFrames[row][col];
  }

  function begin(next: Action, duration = Infinity) {
    action = next;
    started = clock;
    deadline = clock + duration;
    host.dataset.action = next;
    button.setAttribute('aria-label', next === 'kite' ? '让 Clawd 收起风筝' : '和 Clawd 打个招呼');
    if (next === 'look') updateGaze();
    if (next === 'walk') walkStep = 0;
    if (next === 'wave') waveEnds = Infinity;
  }

  function reset() {
    x = range;
    direction = -1;
    clock = 0;
    nextAct = 11000;
    nextKite = 12000;
    kiteFlown = false;
    hoverPointer = undefined;
    recent.length = 0;
    place();
    if (motion.matches) {
      begin('look');
      pose('laptop', Math.round(clips.laptop.length * 0.55));
    } else {
      begin('entrance');
      pose('jumping', 5, 1);
      place(110, -56);
    }
  }

  function advance() {
    const age = clock - started;
    const frame = Math.floor(age / frameMs);
    const focused = button.matches(':focus-visible');
    if (action === 'walk' || action === 'look') {
      if (clock >= nextAct) {
        nextAct += 11000;
        if (!focused && Math.random() < 0.55) {
          act = chooseAct(recent);
          recent.push(act);
          if (recent.length > 5) recent.shift();
          begin('act');
          return;
        }
      }
      if (clock >= nextKite) {
        nextKite += 12000;
        if (!focused && !kiteFlown && Math.random() < 0.45) {
          kiteFlown = true;
          reelAt = clock + 38000 + Math.random() * 10000;
          begin('kite');
          return;
        }
      }
    } else {
      // A missed random event does not queue behind a long-running performance.
      if (clock >= nextAct) nextAct += 11000;
      if (clock >= nextKite) nextKite += 12000;
    }

    switch (action) {
      case 'entrance': {
        const t = Math.min(1, age / (7 * frameMs));
        const bounce = Math.min(1, Math.max(0, (age - 7 * frameMs) / 130));
        place(110 * (1 - t) ** 1.6, -56 * (1 - t * t * (2 - t)) - 20 * bounce * (1 - bounce));
        pose('jumping', Math.min(20, 5 + frame), 1);
        if (frame >= 16) begin('look', 900);
        break;
      }
      case 'walk': {
        const step = Math.max(0, frame - 4);
        if (step > walkStep) {
          x = Math.max(0, Math.min(range, x + direction * 2 * (step - walkStep)));
          walkStep = step;
          place();
          if (x === 0 || x === range) { begin('turn'); break; }
        }
        pose('walking', frame < 4 ? frame : 8 + step % 16);
        if (clock >= deadline || focused) begin('look', 1000 + Math.random() * 2200);
        break;
      }
      case 'turn':
        pose('turning', direction > 0 ? 15 + Math.min(7, frame) : 22 - Math.min(7, frame), 1);
        if (frame >= 7) {
          direction *= -1;
          begin('walk', 2200 + Math.random() * 2400);
        }
        break;
      case 'look':
        pose('looking', gaze, 1);
        if (!focused && range > 24 && clock >= deadline) begin('walk', 2200 + Math.random() * 2400);
        break;
      case 'wave':
        pose('waving', Math.max(0, 16 - Math.abs(16 - frame)));
        if (age >= 32 * frameMs + 150 || clock >= waveEnds) begin('look', 900);
        break;
      case 'act': {
        const hold = act === 'coffee' ? 4500 : act === 'watering' ? 5000 : 0;
        const at = Math.round(clips[act].length * (act === 'coffee' ? 0.55 : 0.6)) * frameMs;
        const held = Math.min(hold, Math.max(0, age - at));
        const index = Math.floor((age - held) / frameMs);
        if (index < clips[act].length) pose(act, index);
        else begin('look', 900);
        break;
      }
      case 'kite': {
        // The kite is aloft on frames 6–89. Clicking it plays the reel-in tail.
        const index = clock >= reelAt ? 90 + Math.floor((clock - reelAt) / frameMs)
          : frame < 6 ? frame : 6 + (frame - 6) % 84;
        if (index < clips.kite.length) pose('kite', index, 1);
        else begin('look', 900);
        break;
      }
    }
  }

  function tick(now: number) {
    clock += Math.min(150, now - (lastTick ?? now));
    lastTick = now;
    advance();
    raf = requestAnimationFrame(tick);
  }

  function syncPlayback() {
    cancelAnimationFrame(raf);
    lastTick = undefined;
    if (visible && !document.hidden && !motion.matches) raf = requestAnimationFrame(tick);
  }

  const viewport = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) reset();
    syncPlayback();
  });
  viewport.observe(track);
  const resize = new ResizeObserver(() => {
    const width = track.clientWidth;
    if (width === range) return;
    x = range ? x / range * width : width;
    range = width;
    place();
  });
  resize.observe(track);
  motion.addEventListener('change', () => { reset(); syncPlayback(); }, options);
  document.addEventListener('visibilitychange', syncPlayback, options);
  window.addEventListener('pointermove', (event) => {
    if (!visible || motion.matches || event.pointerType === 'touch') return;
    pointer = { x: event.clientX, y: event.clientY };
    updateGaze();
  }, { ...options, passive: true });

  function greet(pointerId?: number) {
    if (action !== 'walk' && action !== 'look') return;
    hoverPointer = pointerId;
    if (motion.matches) pose('waving', 15);
    else begin('wave');
  }

  button.addEventListener('pointerenter', (event) => {
    if (event.pointerType !== 'touch' && event.buttons === 0) greet(event.pointerId);
  }, options);
  button.addEventListener('pointerleave', (event) => {
    if (event.pointerId !== hoverPointer) return;
    hoverPointer = undefined;
    if (motion.matches) pose('laptop', Math.round(clips.laptop.length * 0.55));
    else if (action === 'wave') waveEnds = clock + 250;
  }, options);
  // Older browsers send click as a MouseEvent, including after a touch tap.
  button.addEventListener('pointerdown', (event) => {
    if (event.isPrimary) pressedPointerType = event.pointerType;
  }, options);
  button.addEventListener('click', (event) => {
    const pointerType = event.pointerType || pressedPointerType;
    pressedPointerType = '';
    if (action === 'kite') {
      reelAt = Math.min(reelAt, clock);
    } else if (pointerType === 'touch' || event.detail === 0) greet();
  }, options);

  button.disabled = false;
  reset();
  host.dataset.ready = '';
  return () => {
    cancelAnimationFrame(raf);
    viewport.disconnect();
    resize.disconnect();
    listeners.abort();
  };
}
