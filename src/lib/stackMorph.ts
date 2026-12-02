// Each title and technology keeps its DOM node across both layouts. Measure only at
// the two endpoints; the inner index stays at its natural size as the frame resizes.
export type StackView = 'category' | 'overview';

const travel = { duration: 340, easing: 'cubic-bezier(.22, 1, .36, 1)' };
const position = (x: number, y: number) => `translate(${x}px, ${y}px)`;

// A wrapped line may merge with the previous line in the other layout. Keep
// the two lines apart until their logos have reached different columns.
function skillPaths(first: DOMRect[], last: DOMRect[]): Keyframe[][] {
  if (!first.length) return [];
  const driftX = last[0].left - first[0].left;
  const driftY = last[0].top - first[0].top;
  let lane = 0;
  return first.map((from, i) => {
    const to = last[i];
    const dx = from.left - to.left;
    const dy = from.top - to.top;
    if (i && (from.top > first[i - 1].top + 2 || to.top > last[i - 1].top + 2)) {
      const midpoint = ((from.top - first[0].top) + (to.top - last[0].top)) / 2;
      lane = Math.max(lane + 26, midpoint);
    }
    const laneOffset = first[0].top + lane - to.top;
    return [
      { transform: position(dx, dy) },
      { offset: 0.2, transform: position(dx + driftX * 0.2, laneOffset + driftY * 0.2) },
      { offset: 0.76, transform: position(-driftX * 0.24, laneOffset + driftY * 0.76) },
      { transform: 'none' },
    ];
  });
}

export class StackMorph {
  private animations = new Set<Animation>();
  private outgoing: Animation[] = [];
  private releaseTimer?: number;
  private pendingLayout?: (onLayout?: () => void) => void;

  constructor(private frame: HTMLElement, private index: HTMLElement) {}

  private play(element: Element, frames: Keyframe[], timing: KeyframeAnimationOptions) {
    const animation = element.animate(frames, timing);
    this.animations.add(animation);
    // Release the effect as soon as its underlying layout can take over.
    if (!timing.fill || timing.fill === 'backwards') {
      animation.onfinish = () => this.animations.delete(animation);
    }
    return animation;
  }

  cancel() {
    clearTimeout(this.releaseTimer);
    this.pendingLayout = undefined;
    this.index.removeAttribute('data-releasing');
    for (const animation of this.animations) animation.cancel();
    this.animations.clear();
    this.outgoing = [];
  }

  settle(onLayout?: () => void) {
    const layout = this.pendingLayout;
    this.cancel();
    if (layout) layout(onLayout);
    else onLayout?.();
  }

  run(view: StackView, panel: HTMLElement, commit: () => void, onLayout?: () => void) {
    clearTimeout(this.releaseTimer);
    for (const animation of this.outgoing) {
      animation.cancel();
      this.animations.delete(animation);
    }
    const expanding = view === 'overview';
    const others = Array.from(this.index.querySelectorAll<HTMLElement>('.skill-bands'))
      .filter(bands => !panel.contains(bands));
    const detail = [
      ...this.index.querySelectorAll('.stack-tier, .category-count, .category-chevron, .practice-meta'),
      ...panel.querySelectorAll('.panel-heading, .skill-band h4'),
    ];
    const overview = Array.from(this.index.querySelectorAll('.domain-subtitle, .focus-arrow, .practice-shortcut'));
    const practices = panel.querySelector('governance-practices');
    if (expanding && practices) detail.push(practices);
    const outgoing = expanding ? detail : [...overview, ...others];
    this.index.setAttribute('data-releasing', '');
    this.outgoing = outgoing.map(element =>
      this.play(element, [{ opacity: getComputedStyle(element).opacity }, { opacity: 0 }],
        { duration: 76, easing: 'ease-in', fill: 'forwards' }));

    this.pendingLayout = (ready = onLayout) => { commit(); ready?.(); };
    this.releaseTimer = window.setTimeout(() => {
      const titles = Array.from(this.index.querySelectorAll('.category-name'));
      const shared = [...titles, ...panel.querySelectorAll('.skill-item')];
      // Read the live, possibly mid-flight positions before cancelling the previous trip.
      const first = shared.map(node => node.getBoundingClientRect());
      const oldHeight = this.frame.getBoundingClientRect().height;
      this.cancel();
      commit();
      const last = shared.map(node => node.getBoundingClientRect());
      const newHeight = this.frame.getBoundingClientRect().height;
      // Card navigation needs final, untransformed geometry to calculate its destination.
      onLayout?.();

      const paths = skillPaths(first.slice(titles.length), last.slice(titles.length));
      shared.forEach((node, index) => {
        const dx = first[index].left - last[index].left;
        const dy = first[index].top - last[index].top;
        if (Math.abs(dx) + Math.abs(dy) > 0.5) {
          this.play(node, paths[index - titles.length] ?? [{ transform: position(dx, dy) }, { transform: 'none' }], travel);
        }
      });
      this.play(this.frame, [{ height: oldHeight + 'px' }, { height: newHeight + 'px' }], travel);

      for (const element of expanding ? overview : detail) {
        this.play(element, [{ opacity: 0 }, { opacity: getComputedStyle(element).opacity }],
          { duration: 160, delay: 75, easing: 'ease-out', fill: 'backwards' });
      }
      if (!expanding && practices) {
        this.play(practices, [{ opacity: 0 }, { opacity: 1 }],
          { duration: 170, delay: 165, easing: 'ease-out', fill: 'backwards' });
      }
      if (expanding) {
        others.forEach((bands, index) => {
          this.play(bands, [{ opacity: 0, transform: position(0, 5) }, { opacity: 1, transform: 'none' }],
            { duration: 200, delay: 40 + index * 24, easing: 'ease-out', fill: 'backwards' });
        });
      }
    }, 76);
  }
}
