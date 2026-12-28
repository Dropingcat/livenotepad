// www/js/control.js
// Система управления по платформам. Чистая детекция + инсталлер с uninstall.
import { detectPlatform, PLATFORMS } from './platform.js';

export const INPUT_MODELS = Object.freeze({
  TOUCH: 'touch',
  KEYBOARD: 'pointer+keyboard',
});

export const NAVIGATION_MODELS = Object.freeze({
  HARDWARE_BACK: 'hardware-back',
  HISTORY: 'history',
  EXTENSION_TAB: 'extension-tab',
});

export const LIFECYCLE_MODELS = Object.freeze({
  CAPACITOR: 'capacitor',
  VISIBILITY: 'visibility',
});

export const VIEWPORT_MODELS = Object.freeze({
  FIXED: 'fixed',
  ADDRESS_BAR_COLLAPSING: 'address-bar-collapsing',
  FIXED_PANEL: 'fixed-panel',
  EXTENSION_POPUP: 'extension-popup',
});

export const CONTEXT_ACTIONS = Object.freeze({
  LONG_PRESS: 'long-press',
  RIGHT_CLICK: 'right-click',
});

export function detectControlProfile(env = {}) {
  const platform = detectPlatform(env);

  const input = (platform === PLATFORMS.WEB_DESKTOP || platform === PLATFORMS.EXT)
    ? INPUT_MODELS.KEYBOARD
    : INPUT_MODELS.TOUCH;

  const navigation = platform === PLATFORMS.APK
    ? NAVIGATION_MODELS.HARDWARE_BACK
    : platform === PLATFORMS.EXT
      ? NAVIGATION_MODELS.EXTENSION_TAB
      : NAVIGATION_MODELS.HISTORY;

  const lifecycle = platform === PLATFORMS.APK
    ? LIFECYCLE_MODELS.CAPACITOR
    : LIFECYCLE_MODELS.VISIBILITY;

  const viewport = platform === PLATFORMS.WEB_MOBILE
    ? VIEWPORT_MODELS.ADDRESS_BAR_COLLAPSING
    : platform === PLATFORMS.WEB_DESKTOP
      ? VIEWPORT_MODELS.FIXED_PANEL
      : platform === PLATFORMS.EXT
        ? VIEWPORT_MODELS.EXTENSION_POPUP
        : VIEWPORT_MODELS.FIXED;

  const contextAction = input === INPUT_MODELS.TOUCH
    ? CONTEXT_ACTIONS.LONG_PRESS
    : CONTEXT_ACTIONS.RIGHT_CLICK;

  return { platform, input, navigation, lifecycle, viewport, contextAction };
}

export function installControlSystem(env = {}, handlers = {}) {
  const profile = detectControlProfile(env);
  const disposers = [];

  if (profile.navigation === NAVIGATION_MODELS.HARDWARE_BACK) {
    const capApp = env.capacitor?.Plugins?.App ?? env.capacitor?.App;
    if (capApp?.addListener) {
      const sub = capApp.addListener('backButton', (data) => handlers.onBack?.(data));
      disposers.push(() => { try { sub?.remove?.(); } catch { /* no-op */ } });
    }
  } else if (profile.navigation === NAVIGATION_MODELS.HISTORY) {
    const win = env.window ?? (typeof window !== 'undefined' ? window : null);
    if (win?.addEventListener) {
      const onPop = (e) => handlers.onBack?.(e);
      win.addEventListener('popstate', onPop);
      disposers.push(() => win.removeEventListener?.('popstate', onPop));
    }
  }

  if (profile.lifecycle === LIFECYCLE_MODELS.CAPACITOR) {
    const capApp = env.capacitor?.Plugins?.App ?? env.capacitor?.App;
    if (capApp?.addListener) {
      const p = capApp.addListener('pause', () => handlers.onPause?.());
      const r = capApp.addListener('resume', () => handlers.onResume?.());
      disposers.push(() => { try { p?.remove?.(); r?.remove?.(); } catch { /* no-op */ } });
    }
  } else {
    const doc = env.document ?? (typeof document !== 'undefined' ? document : null);
    if (doc?.addEventListener) {
      const onVis = () => {
        if (doc.visibilityState === 'hidden') handlers.onPause?.();
        else handlers.onResume?.();
      };
      doc.addEventListener('visibilitychange', onVis);
      disposers.push(() => doc.removeEventListener?.('visibilitychange', onVis));
    }
  }

  return {
    profile,
    uninstall() { for (const d of disposers) d(); },
  };
}

export function getViewportMetrics(env = {}) {
  const profile = detectControlProfile(env);
  const win = env.window ?? (typeof window !== 'undefined' ? window : null);
  const width = win?.innerWidth ?? 0;
  const height = win?.innerHeight ?? 0;
  const safeTop = Number(env.safeAreaTop ?? 0) || 0;
  const safeBottom = Number(env.safeAreaBottom ?? 0) || 0;
  return {
    profile: profile.viewport,
    width, height, safeTop, safeBottom,
    usableHeight: Math.max(0, height - safeTop - safeBottom),
  };
}