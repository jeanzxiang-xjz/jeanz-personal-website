import { StackMorph, type StackView } from './stackMorph';
import { GovernancePractices } from './governancePractices';

// One selection drives both the capability cards and the responsive technology index.
class CapabilityExplorer extends HTMLElement {
  private choices!: HTMLButtonElement[];
  private links!: HTMLAnchorElement[];
  private panels!: HTMLElement[];
  private modes!: HTMLButtonElement[];
  private readonly reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  private selected!: string;
  private view: StackView = 'category';
  private morph!: StackMorph;
  private events?: AbortController;
  private landing?: AbortController;
  private confirmation?: Animation;
  private entrance?: Animation;
  private practices!: GovernancePractices;
  private practiceLanding?: AbortController;

  connectedCallback() {
    this.choices = Array.from(this.querySelectorAll('[data-category]'));
    this.links = Array.from(this.querySelectorAll('[data-capability]'));
    this.panels = Array.from(this.querySelectorAll('[data-panel]'));
    this.practices = this.querySelector('governance-practices')!;
    this.modes = Array.from(this.querySelectorAll('[data-mode]'));
    this.selected = this.querySelector<HTMLElement>('[data-default]')!.dataset.default!;
    const index = this.querySelector<HTMLElement>('.stack-browser')!;
    this.morph = new StackMorph(index.parentElement!, index);
    this.events = new AbortController();
    const { signal } = this.events;
    this.addEventListener('click', this.onClick, { signal });
    window.addEventListener('hashchange', this.readFragment, { signal });
    const settle = () => this.morph.settle();
    window.addEventListener('resize', settle, { signal });
    this.reducedMotion.addEventListener('change', settle, { signal });
    // Astro can attach the entire subtree at once. Let the inner reader connect first.
    queueMicrotask(() => { if (!signal.aborted) this.readFragment(); });
  }

  disconnectedCallback() {
    this.events?.abort();
    this.morph.cancel();
    this.cancelLanding();
    this.entrance?.cancel();
  }

  private readFragment = () => {
    this.morph.cancel();
    // The connection-pool entry moved from the practice reader into the data category.
    if (location.hash === '#practice-pool') {
      history.replaceState(history.state, '', '#stack-data');
      this.selected = 'data';
      this.view = 'category';
      this.render();
      this.goToStack(this.choices.find(choice => choice.dataset.category === 'data')!);
      return;
    }
    const practiceTarget = document.getElementById(location.hash.slice(1));
    if (practiceTarget === this.practices || (practiceTarget?.dataset.practiceDetail && this.practices.contains(practiceTarget))) {
      this.selected = 'distributed';
      this.view = 'category';
      this.render();
      this.practices.reveal(practiceTarget.dataset.practiceDetail);
      if (practiceTarget === this.practices) this.practices.focusIndex();
      else {
        practiceTarget.focus({ preventScroll: true });
        practiceTarget.scrollIntoView({ block: 'start', behavior: 'instant' });
      }
      return;
    }
    const match = this.choices.find(button => location.hash === `#stack-${button.dataset.category}`);
    if (match) {
      this.selected = match.dataset.category!;
      this.view = 'category';
    }
    this.render();
  };

  private render() {
    this.dataset.view = this.view;
    const browsing = this.view === 'category';
    const current = this.choices.find(button => button.dataset.category === this.selected)!;
    for (const choice of this.choices) {
      choice.disabled = false;
      if (browsing) {
        choice.setAttribute('aria-expanded', String(choice === current));
        choice.removeAttribute('aria-label');
      } else {
        choice.removeAttribute('aria-expanded');
        choice.setAttribute('aria-label', '聚焦' + choice.querySelector('.category-name')!.textContent);
      }
    }
    for (const panel of this.panels) panel.inert = browsing && panel.dataset.panel !== this.selected;
    for (const mode of this.modes) mode.setAttribute('aria-pressed', String(mode.dataset.mode === this.view));
    for (const link of this.links) {
      if (browsing && link.dataset.capability === current.dataset.parent) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    }
  }

  private cancelLanding() {
    this.practiceLanding?.abort();
    if (this.landing && !this.landing.signal.aborted) {
      this.landing.abort();
      window.scrollTo({ top: scrollY, behavior: 'instant' });
    }
    this.confirmation?.cancel();
  }

  private select(category: string, view: StackView, onLayout?: () => void) {
    this.cancelLanding();
    if (this.selected === category && this.view === view) {
      if (onLayout) this.morph.settle(onLayout);
      return;
    }
    const wasCategory = this.dataset.view === 'category';
    const changedCategory = this.selected !== category;
    this.selected = category;
    this.view = view;
    this.entrance?.cancel();
    const panel = this.panels.find(item => item.dataset.panel === category)!;
    const commit = () => {
      this.render();
      const fragment = document.getElementById(location.hash.slice(1));
      if (fragment && (this.panels.includes(fragment) || this.practices.contains(fragment))) {
        history.replaceState(history.state, '', view === 'category' ? '#' + panel.id : '#stack');
      }
    };
    if (this.dataset.view !== view && !this.reducedMotion.matches) {
      for (const mode of this.modes) mode.setAttribute('aria-pressed', String(mode.dataset.mode === view));
      this.morph.run(view, panel, commit, onLayout);
      return;
    }

    this.morph.cancel();
    commit();
    onLayout?.();
    if (wasCategory && view === 'category' && changedCategory && !this.reducedMotion.matches) {
      this.entrance = panel.animate(
        [{ opacity: 0.4, transform: 'translateY(5px)' }, { opacity: 1, transform: 'translateY(0)' }],
        { duration: 180, easing: 'ease-out' },
      );
    }
  }

  private onClick = (event: MouseEvent) => {
    if (!(event.target instanceof Element) || event.defaultPrevented) return;
    const target = event.target;
    const practiceLink = target.closest<HTMLAnchorElement>('[data-governance-entry], [data-tech-practice]');
    if (practiceLink) {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      const firstPractice = practiceLink.dataset.techPractice?.split(/\s+/).find(Boolean);
      this.practices.reveal(firstPractice);
      this.select('distributed', 'category', () => this.landOnPractices());
      return;
    }
    const mode = target.closest<HTMLButtonElement>('[data-mode]');
    if (mode) {
      this.select(this.selected, mode.dataset.mode === 'overview' ? 'overview' : 'category');
      return;
    }
    const choice = target.closest<HTMLButtonElement>('[data-category]');
    if (choice) {
      const fromOverview = this.dataset.view === 'overview';
      const before = choice.getBoundingClientRect().top;
      this.select(choice.dataset.category!, 'category', () => {
        const top = choice.getBoundingClientRect().top;
        if (fromOverview) {
          const sticky = document.querySelector('header.sticky')?.getBoundingClientRect().bottom ?? 0;
          if (top < sticky || top >= innerHeight) this.goToStack(choice);
        } else if (matchMedia('(max-width: 47.999rem)').matches) {
          // Keep the tapped accordion header in place as the previous one folds.
          window.scrollBy({ top: top - before, behavior: 'instant' });
        }
      });
      return;
    }

    const card = target.closest('#capabilities article');
    const link = card?.querySelector<HTMLAnchorElement>('[data-capability]');
    if (!link || target.closest('button, [role="button"], input, a:not([data-capability])')) return;
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (window.getSelection()?.type === 'Range') return;
    const destination = this.choices.find(button => link.hash === `#stack-${button.dataset.category}`);
    if (!destination) return;
    event.preventDefault();
    this.select(destination.dataset.category!, 'category', () => this.goToStack(destination));
  };

  private landOnPractices() {
    if (this.reducedMotion.matches) {
      this.practices.focusIndex();
      return;
    }
    const landing = new AbortController();
    this.practiceLanding = landing;
    const { signal } = landing;
    for (const type of ['wheel', 'touchstart', 'pointerdown', 'keydown']) {
      window.addEventListener(type, () => landing.abort(), { signal, passive: true, once: true });
    }
    // The frame can still clip the reader while changing layout. Measure and
    // focus it after the frame reaches its natural height, including after rotation.
    requestAnimationFrame(async () => {
      if (signal.aborted) return;
      const animations = this.querySelector('.stack-frame')!.getAnimations();
      await Promise.allSettled(animations.map(animation => animation.finished));
      if (signal.aborted) return;
      landing.abort();
      this.practices.focusIndex();
    });
  }

  private goToStack(choice: HTMLButtonElement) {
    const heading = this.querySelector<HTMLElement>('.stack-heading')!;
    const stickyBottom = document.querySelector('body > header, header.sticky')?.getBoundingClientRect().bottom ?? 0;
    const inset = Math.max(0, stickyBottom) + 28;
    const headingTop = heading.getBoundingClientRect().top;
    const firstContent = this.querySelector<HTMLElement>(`#stack-${this.selected} .skill-item`)!;
    const readingBottom = Math.max(firstContent.getBoundingClientRect().bottom, choice.getBoundingClientRect().bottom);
    // Prefer the heading; on short screens move just far enough to include the selection.
    const targetTop = Math.max(headingTop, readingBottom + 16 - innerHeight + inset);
    const destination = Math.max(0, Math.min(
      scrollY + targetTop - inset, document.documentElement.scrollHeight - innerHeight,
    ));
    choice.focus({ preventScroll: true });
    const confirm = () => {
      if (this.reducedMotion.matches) return;
      this.confirmation = choice.animate(
        [{ borderColor: 'var(--accent)' }, { borderColor: getComputedStyle(choice).borderColor }],
        { duration: 270, easing: 'ease-out' },
      );
    };
    if ((headingTop >= inset - 2 && readingBottom <= innerHeight - 16) || Math.abs(scrollY - destination) <= 2) {
      confirm();
      return;
    }
    if (this.reducedMotion.matches) {
      window.scrollTo({ top: destination, behavior: 'instant' });
      return;
    }

    const landing = new AbortController();
    this.landing = landing;
    const { signal } = landing;
    const stop = () => this.cancelLanding();
    for (const type of ['wheel', 'touchstart', 'pointerdown', 'keydown']) {
      window.addEventListener(type, stop, { signal, passive: true, once: true });
    }
    // Use actual scroll progress, including on engines without a scrollend event.
    let lastY = scrollY;
    let lastMove = performance.now();
    const settle = (now: number) => {
      if (signal.aborted) return;
      if (Math.abs(scrollY - destination) <= 2) {
        landing.abort();
        confirm();
      } else if (now - lastMove > 250 && scrollY === lastY) {
        landing.abort();
      } else {
        if (scrollY !== lastY) lastMove = now;
        lastY = scrollY;
        requestAnimationFrame(settle);
      }
    };
    window.scrollTo({ top: destination, behavior: 'smooth' });
    requestAnimationFrame(settle);
  }
}

if (!customElements.get('governance-practices')) customElements.define('governance-practices', GovernancePractices);
if (!customElements.get('capability-explorer')) customElements.define('capability-explorer', CapabilityExplorer);
