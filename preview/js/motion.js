// Движение интерфейса: единая длительность и политика reduced-motion.
export const FLIP_MS = 200;
export const REDUCED_ATTR = 'data-reduced-motion';

// При prefers-reduced-motion анимации выключаются (0), иначе — FLIP_MS.
export function resolveFlipDuration(prefersReduced) {
  return prefersReduced === true ? 0 : FLIP_MS;
}

// CSS-строка для инлайн-применения длительности (используется в отчётах/тестах).
export function flipCssDuration(prefersReduced) {
  return `${resolveFlipDuration(prefersReduced)}ms`;
}

// Токен на <html>: CSS/JS читают его без перерисовки всего дерева.
export function applyReducedMotionToken(reduced, doc = typeof document !== 'undefined' ? document : null) {
  if (!doc || !doc.documentElement || !doc.documentElement.dataset) return false;
  doc.documentElement.dataset.reducedMotion = reduced ? 'true' : 'false';
  return true;
}

// Адаптер matchMedia: одна именованная функция, идемпотентный init, dispose глушит поздние события.
export function createMotionWatcher(target = typeof window !== 'undefined' ? window : null, opts = {}) {
  const noop = { init() {}, dispose() {}, isReduced: () => false, onChange: null, bound: false, disposed: false };
  if (!target || typeof target.matchMedia !== 'function') return noop;
  const doc = opts.document ?? (typeof document !== 'undefined' ? document : null);
  const mql = target.matchMedia('(prefers-reduced-motion: reduce)');
  let reduced = !!(mql && mql.matches);
  let bound = false;
  let disposed = false;
  const onChange = (e) => {
    if (disposed) return;
    reduced = !!(e && e.matches);
    applyReducedMotionToken(reduced, doc);
  };
  const add = () => {
    if (mql && typeof mql.addEventListener === 'function') mql.addEventListener('change', onChange);
    else if (mql && typeof mql.addListener === 'function') mql.addListener(onChange);
  };
  const remove = () => {
    if (mql && typeof mql.removeEventListener === 'function') mql.removeEventListener('change', onChange);
    else if (mql && typeof mql.removeListener === 'function') mql.removeListener(onChange);
  };
  return {
    mql,
    onChange,
    init() { if (bound || disposed) return; bound = true; add(); applyReducedMotionToken(reduced, doc); },
    dispose() { if (disposed) return; disposed = true; if (bound) remove(); bound = false; },
    isReduced() { return reduced; },
    get bound() { return bound; },
    get disposed() { return disposed; },
  };
}
