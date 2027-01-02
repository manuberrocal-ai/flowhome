type StudioModule = typeof import('./setup-studio');
type Studio = ReturnType<StudioModule['initStudio']>;

// The room photo and its ordinary links work independently of the full planner.
// Keep only the last unhandled intent. Never replay a click or manufacture analytics.
export function prepareStudio(root: HTMLElement, stylesheet: string, load: () => Promise<StudioModule>) {
  const fold = root.closest<HTMLDetailsElement>('[data-studio-fold]');
  const hero = document.querySelector<HTMLElement>('[data-room-explorer]');
  const controls = document.querySelectorAll<HTMLButtonElement>('[data-open-studio]');
  let observer: IntersectionObserver | undefined;
  let studio: Studio | undefined;
  let requested = false;
  let pending: HTMLButtonElement | undefined;
  let feedback: { label: HTMLElement; text: string } | undefined;
  let lamp: string | undefined;

  function release() {
    if (feedback) feedback.label.textContent = feedback.text;
    feedback = undefined;
    pending?.removeAttribute('aria-busy');
    pending = undefined;
  }

  function activate() {
    if (requested) return;
    requested = true;
    observer?.disconnect();
    observer = undefined;
    root.setAttribute('aria-busy', 'true');
    // A CSS import inside an Astro client module can still be hoisted into the
    // document head. Request this build asset alongside the JS only on demand.
    const styles = new Promise<void>((resolve, reject) => {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = stylesheet;
      link.onload = () => resolve();
      link.onerror = () => reject(new Error('Studio styles unavailable'));
      document.head.append(link);
    });
    void Promise.all([load(), styles]).then(([module]) => {
      studio = module.initStudio(root);
      const button = pending;
      release();
      if (lamp) studio.setLamp(lamp);
      if (button && button.isConnected && !button.closest('[hidden]')) studio.openFrom(button);
    }).catch(() => {
      // Preserve keyboard position only while the visitor is still on this action.
      const fallback = pending && document.activeElement === pending
        ? pending.closest('.selection-action')?.querySelector<HTMLAnchorElement>('[data-model-fallback]')
        : null;
      release();
      root.setAttribute('inert', '');
      controls.forEach(button => { button.hidden = true; });
      fallback?.focus({ preventScroll: true });
    }).finally(() => {
      root.removeAttribute('aria-busy');
      window.removeEventListener('hashchange', route);
      fold?.removeEventListener('toggle', checkFold);
    });
  }

  function checkFold() {
    if (fold?.open) activate();
    else release();
  }
  function route() {
    release();
    lamp = undefined;
    if (/^#(?:studio(?:-|$)|room-plan-|explore-|room-|lamp-demo)/.test(location.hash)) activate();
  }

  controls.forEach(button => {
    button.hidden = false;
    button.addEventListener('click', () => {
      if (studio) return studio.openFrom(button);
      release();
      pending = button;
      button.setAttribute('aria-busy', 'true');
      const label = button.querySelector<HTMLElement>('[data-launch-label]');
      if (label) {
        feedback = { label, text: label.textContent ?? '' };
        label.textContent = 'Loading setup…';
      }
      if (button.closest('.selection-action') && hero) hero.dataset.pendingSelection = button.dataset.openStudio!;
      activate();
    });
  });
  document.addEventListener('flowhome:lamp-choice', event => {
    const value = (event as CustomEvent<string>).detail;
    if (studio) return studio.setLamp(value);
    release();
    lamp = value;
    activate();
  });
  document.addEventListener('flowhome:scene-change', () => {
    release();
    lamp = undefined;
    activate();
  });
  window.addEventListener('hashchange', route);
  fold?.addEventListener('toggle', checkFold);
  route();
  if (requested) return;
  if (!fold || fold.open || !('IntersectionObserver' in window)) return activate();
  observer = new IntersectionObserver(entries => {
    if (entries.some(entry => entry.isIntersecting)) activate();
  }, { rootMargin: '300px 0px' });
  observer.observe(fold);
  if (hero) observer.observe(hero);
}
