// www/js/platform.js
// Адаптер платформы. Чистые функции, инъекция env для тестов.

export const PLATFORMS = Object.freeze({
  WEB_MOBILE: 'web-mobile',
  WEB_DESKTOP: 'web-desktop',
  APK: 'apk',
  EXT: 'extension',   // хост передаёт env.host = 'extension'
});

function defaultEnv() {
  const w = typeof window !== 'undefined' ? window : undefined;
  return {
    capacitor: w?.Capacitor,
    matchMedia: w && typeof w.matchMedia === 'function' ? w.matchMedia.bind(w) : undefined,
    navigator: typeof navigator !== 'undefined' ? navigator : undefined,
    documentElement: typeof document !== 'undefined' ? document.documentElement : undefined,
    getComputedStyle: typeof window !== 'undefined' && typeof window.getComputedStyle === 'function'
      ? window.getComputedStyle.bind(window) : undefined,
    hapticFn: w?.__hapticLight,
  };
}

export function detectPlatform(env = {}) {
  if (env.host === 'extension') return PLATFORMS.EXT;
  const { capacitor, matchMedia } = env;

  if (capacitor && typeof capacitor.isNativePlatform === 'function' && capacitor.isNativePlatform()) {
    return PLATFORMS.APK;
  }
  if (typeof matchMedia === 'function') {
    const coarse = matchMedia('(pointer: coarse)');
    if (coarse && coarse.matches) return PLATFORMS.WEB_MOBILE;
  }
  return PLATFORMS.WEB_DESKTOP;
}

export function getPlatform(env) {
  return detectPlatform(env ?? defaultEnv());
}

export function hapticLight(env) {
  const e = env ?? defaultEnv();

  if (typeof e.hapticFn === 'function') {
    try { e.hapticFn(); return true; } catch { /* no-op */ }
  }
  if (e.capacitor?.Plugins?.Haptics?.impact) {
    try { e.capacitor.Plugins.Haptics.impact({ style: 'LIGHT' }); return true; } catch { /* no-op */ }
  }
  return false;
}

export async function shareText(text, env) {
  const e = env ?? defaultEnv();
  const nav = e.navigator;
  const payload = String(text ?? '');

  if (nav && typeof nav.share === 'function') {
    try {
      await nav.share({ text: payload });
      return { ok: true, via: 'share' };
    } catch (err) {
      return { ok: false, via: 'share', error: err?.message ?? 'share-failed' };
    }
  }
  if (nav?.clipboard && typeof nav.clipboard.writeText === 'function') {
    try {
      await nav.clipboard.writeText(payload);
      return { ok: true, via: 'clipboard' };
    } catch (err) {
      return { ok: false, via: 'clipboard', error: err?.message ?? 'clipboard-failed' };
    }
  }
  return { ok: false, via: 'none' };
}

export function safeAreaInsets(env) {
  const e = env ?? defaultEnv();
  const root = e.documentElement;
  const cs = e.getComputedStyle && root ? e.getComputedStyle(root) : null;

  const read = (name) => {
    if (!cs || typeof cs.getPropertyValue !== 'function') return 0;
    const raw = cs.getPropertyValue(name);
    const n = parseFloat(raw);
    return Number.isFinite(n) ? n : 0;
  };

  return {
    top: read('--safe-area-top'),
    right: read('--safe-area-right'),
    bottom: read('--safe-area-bottom'),
    left: read('--safe-area-left'),
  };
}

export function applyPlatformClass(env) {
  const e = env ?? defaultEnv();
  const platform = detectPlatform(e);
  const root = e.documentElement;

  if (root?.classList) {
    root.classList.remove('platform-web-mobile', 'platform-web-desktop', 'platform-apk');
    root.classList.add(`platform-${platform}`);
  }
  return platform;
}