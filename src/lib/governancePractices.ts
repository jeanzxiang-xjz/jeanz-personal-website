// One selected practice drives the shared reader, its index and the related technology marks.
export class GovernancePractices extends HTMLElement {
  private choices!: HTMLAnchorElement[];
  private articles!: HTMLElement[];
  private techLinks!: HTMLAnchorElement[];
  private disclosure!: HTMLDetailsElement;
  private index!: HTMLElement;
  private selected = '';
  private readonly narrow = matchMedia('(max-width: 47.999rem)');
  private readonly reduced = matchMedia('(prefers-reduced-motion: reduce)');
  private observer?: ResizeObserver;
  private events?: AbortController;
  private animations: Animation[] = [];
  private programmaticOpen = false;

  connectedCallback() {
    this.choices = Array.from(this.querySelectorAll('[data-practice]'));
    this.articles = Array.from(this.querySelectorAll('[data-practice-detail]'));
    this.techLinks = Array.from(this.closest('.stack-panel')!.querySelectorAll('[data-tech-practice]'));
    this.disclosure = this.querySelector('details')!;
    this.index = this.querySelector('.practice-index')!;
    this.events = new AbortController();
    const { signal } = this.events;
    this.addEventListener('click', this.pick, { signal });
    this.disclosure.addEventListener('toggle', () => {
      this.sync();
      if (this.programmaticOpen) {
        this.programmaticOpen = false;
        return;
      }
      if (this.disclosure.open) this.scrollIntoViewOnExpand();
    }, { signal });
    this.narrow.addEventListener('change', () => this.sync(), { signal });
    this.observer = new ResizeObserver(() => this.position(false));
    this.observer.observe(this.index);
    this.dataset.ready = '';
    this.select(this.selected || this.choices[0].dataset.practice!, false);
  }

  disconnectedCallback() {
    this.events?.abort();
    this.observer?.disconnect();
    this.animations.forEach(animation => animation.cancel());
  }

  private position(animate: boolean) {
    const current = this.choices.find(choice => choice.dataset.practice === this.selected)!;
    if (!this.index.offsetWidth || !this.disclosure.open) return;
    this.index.toggleAttribute('data-moving', animate);
    // Use layout coordinates so a parent entrance animation never offsets the marker.
    this.index.style.setProperty('--pick-x', current.offsetLeft + 'px');
    this.index.style.setProperty('--pick-y', current.offsetTop + 'px');
    this.index.style.setProperty('--pick-width', current.offsetWidth + 'px');
    this.index.style.setProperty('--pick-height', current.offsetHeight + 'px');
  }

  private sync(animate = false) {
    const folded = this.narrow.matches && this.hasAttribute('data-mobile-folded');
    this.choices.forEach(choice => {
      const active = choice.dataset.practice === this.selected;
      if (active) choice.setAttribute('aria-current', 'true');
      else choice.removeAttribute('aria-current');
      if (this.narrow.matches) choice.setAttribute('aria-expanded', String(active && !folded));
      else choice.removeAttribute('aria-expanded');
    });
    this.articles.forEach(article => { article.inert = folded || article.dataset.practiceDetail !== this.selected; });
    this.techLinks.forEach(link => {
      const relatedKeys = (link.dataset.techPractice ?? '').split(/\s+/).filter(Boolean);
      link.toggleAttribute('data-related', this.disclosure.open && !folded && relatedKeys.includes(this.selected));
    });
    this.position(animate);
  }

  private pick = (event: MouseEvent) => {
    const link = event.target instanceof Element && event.target.closest<HTMLAnchorElement>('[data-practice]');
    if (!link || event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    event.preventDefault();
    if (this.narrow.matches && this.selected === link.dataset.practice) {
      this.toggleAttribute('data-mobile-folded');
      this.sync();
    } else this.select(link.dataset.practice!, true);
    if (location.hash.startsWith('#practice-')) history.replaceState(history.state, '', link.hash);
  };

  select(key: string, animate: boolean) {
    const article = this.articles.find(item => item.dataset.practiceDetail === key);
    if (!article) return;
    const changed = this.selected !== key;
    this.selected = key;
    this.removeAttribute('data-mobile-folded');
    this.animations.forEach(animation => animation.cancel());
    this.animations = [];
    this.sync(animate && changed);
    if (animate && changed && !this.reduced.matches) {
      this.animations = [
        article.querySelector('.reading-copy')!.animate(
          [{ opacity: .2, transform: 'translateY(4px)' }, { opacity: 1, transform: 'none' }],
          { duration: 200, easing: 'ease-out' }),
        article.querySelector('svg')!.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 245 }),
      ];
    }
  }

  reveal(key?: string) {
    if (!this.disclosure.open) {
      this.programmaticOpen = true;
      this.disclosure.open = true;
    }
    this.select(key || this.selected, false);
  }

  private scrollIntoViewOnExpand() {
    const trigger = this.querySelector<HTMLElement>('.practice-trigger');
    const body = this.querySelector<HTMLElement>('.practice-body');
    if (!trigger || !body) return;

    const gpRect = this.getBoundingClientRect();
    const frame = this.closest<HTMLElement>('.stack-frame');
    const stickyBottom = Math.max(
      0,
      document.querySelector('body > header, header.sticky')?.getBoundingClientRect().bottom ?? 0,
    );

    const gpTopDoc = gpRect.top + scrollY;
    const expectedGpHeight = Math.max(gpRect.height, trigger.offsetHeight + body.offsetHeight + 2);
    const frameGap = frame ? Math.max(0, frame.getBoundingClientRect().bottom - gpRect.bottom) : 16;
    const expectedBottomDoc = gpTopDoc + expectedGpHeight + frameGap;

    const idealY = expectedBottomDoc + 20 - innerHeight;
    const maxTopY = gpTopDoc - (stickyBottom + 16);
    const expectedScrollHeight = document.documentElement.scrollHeight + Math.max(0, expectedGpHeight - gpRect.height);
    const maxScroll = Math.max(0, expectedScrollHeight - innerHeight);
    const targetY = Math.max(0, Math.min(Math.min(idealY, maxTopY), maxScroll));

    if (targetY <= scrollY + 2) return;
    window.scrollTo({ top: targetY, behavior: this.reduced.matches ? 'instant' : 'smooth' });
  }

  focusIndex() {
    const current = this.choices.find(choice => choice.dataset.practice === this.selected)!;
    current.focus({ preventScroll: true });
    const bounds = this.getBoundingClientRect();
    const header = document.querySelector('header.sticky')?.getBoundingClientRect().bottom ?? 0;
    const inset = this.narrow.matches ? header + 16 :
      Math.max(header + 16, Math.min(innerHeight * .43, innerHeight - bounds.height - 40));
    window.scrollTo({ top: scrollY + bounds.top - inset, behavior: this.reduced.matches ? 'instant' : 'smooth' });
  }
}

