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

    const card = target.closest<HTMLElement>('#capabilities article');
    const link = card?.querySelector<HTMLAnchorElement>('[data-capability]');
    if (!card || !link || target.closest('button, [role="button"], input, a:not([data-capability])')) return;
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (window.getSelection()?.type === 'Range') return;
    const destination = this.choices.find(button => link.hash === `#stack-${button.dataset.category}`);
    if (!destination) return;
    event.preventDefault();
    this.select(destination.dataset.category!, 'category', () => this.goToStack(destination, card));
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

  private goToStack(choice: HTMLButtonElement, card?: HTMLElement) {
    const heading = this.querySelector<HTMLElement>('.stack-heading')!;
    const stickyBottom = Math.max(
      0,
      document.querySelector('body > header, header.sticky')?.getBoundingClientRect().bottom ?? 0,
    );
    const maxScroll = Math.max(0, document.documentElement.scrollHeight - innerHeight);
    const headingRect = heading.getBoundingClientRect();
    const choiceRect = choice.getBoundingClientRect();
    const panel = this.querySelector<HTMLElement>(`#stack-${this.selected}`)!;
    const firstContent = panel.querySelector<HTMLElement>('.skill-item')!;
    const readingBottom = Math.max(firstContent.getBoundingClientRect().bottom, choiceRect.bottom);

    let destination: number;
    let alreadyInView: boolean;

    if (card) {
      // Frame the clicked capability card and the selected tech stack together so
      // both stay visible and switching between cards needs no extra scrolling.
      const cardRect = card.getBoundingClientRect();
      const caption = card.querySelector<HTMLElement>('.cap-caption');
      const captionTopDoc =
        (caption ? caption.getBoundingClientRect().top : Math.max(cardRect.top, cardRect.bottom - 120)) + scrollY;
      const headingTopDoc = headingRect.top + scrollY;
      const bands = panel.querySelector<HTMLElement>('.skill-bands');
      const essentialBottomVp = Math.max(bands ? bands.getBoundingClientRect().bottom : readingBottom, choiceRect.bottom);
      const essentialBottomDoc = essentialBottomVp + scrollY;
      const readingBottomDoc = readingBottom + scrollY;

      const isNarrow = matchMedia('(max-width: 47.999rem)').matches;
      const openPractice = panel.querySelector<HTMLDetailsElement>('governance-practices details[open]');
      const practiceSummary = openPractice?.querySelector<HTMLElement>('summary');
      const frameBottomDoc = this.querySelector<HTMLElement>('.stack-frame')!.getBoundingClientRect().bottom + scrollY;
      const idealBottomDoc = isNarrow
        ? essentialBottomDoc
        : openPractice
          ? Math.max(
            essentialBottomDoc,
            practiceSummary ? practiceSummary.getBoundingClientRect().bottom + scrollY + 20 : essentialBottomDoc,
          )
          : frameBottomDoc;

      const captionMaxY = captionTopDoc - (stickyBottom + 8);
      const cardMinY = cardRect.top + scrollY - (stickyBottom + 20);
      const capHeader = this.querySelector<HTMLElement>('#capabilities [data-reveal]');
      const capHeaderMinY = capHeader ? capHeader.getBoundingClientRect().top + scrollY - (stickyBottom + 16) : cardMinY;
      const headingMaxY = headingTopDoc - (stickyBottom + 24);
      const fallbackStackY = Math.max(headingMaxY, readingBottomDoc + 16 - innerHeight);
      const idealY = idealBottomDoc + 20 - innerHeight;
      const essentialY = essentialBottomDoc + 16 - innerHeight;

      // Avoid awkwardly slicing the section heading above the cards or just the bottom
      // edge of card diagrams: snap cleanly to the section header, card top, or caption top.
      let linkedY: number;
      if (idealY <= capHeaderMinY) {
        linkedY = capHeaderMinY;
      } else if (idealY < cardMinY) {
        linkedY = cardMinY;
      } else if (idealY <= captionMaxY) {
        linkedY = captionMaxY - idealY <= 36 ? Math.min(captionMaxY, fallbackStackY) : idealY;
      } else {
        linkedY = Math.min(Math.max(captionMaxY, essentialY), fallbackStackY);
      }

      destination = Math.max(0, Math.min(linkedY, maxScroll));
      const cardInView = cardRect.bottom >= stickyBottom + 48 && cardRect.top <= innerHeight - 48;
      alreadyInView = cardInView && headingRect.top >= stickyBottom + 8 && essentialBottomVp <= innerHeight - 8;
    } else {
      const inset = stickyBottom + 28;
      // Prefer the heading; on short screens move just far enough to include the selection.
      const targetTop = Math.max(headingRect.top, readingBottom + 16 - innerHeight + inset);
      destination = Math.max(0, Math.min(scrollY + targetTop - inset, maxScroll));
      alreadyInView = headingRect.top >= inset - 2 && readingBottom <= innerHeight - 16;
    }

    choice.focus({ preventScroll: true });
    const confirm = () => {
      if (this.reducedMotion.matches) return;
      this.confirmation = choice.animate(
        [{ borderColor: 'var(--accent)' }, { borderColor: getComputedStyle(choice).borderColor }],
        { duration: 270, easing: 'ease-out' },
      );
    };
    if (alreadyInView || Math.abs(scrollY - destination) <= 2) {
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
