import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_MODELS, NAVIGATION_MODELS, LIFECYCLE_MODELS, VIEWPORT_MODELS, CONTEXT_ACTIONS,
  detectControlProfile, installControlSystem, getViewportMetrics,
} from '../www/js/control.js';
import { PLATFORMS } from '../www/js/platform.js';

function fakeCapApp() {
  const listeners = {};
  return {
    addListener(name, cb) {
      listeners[name] = listeners[name] ?? [];
      listeners[name].push(cb);
      return { remove: () => { listeners[name] = listeners[name].filter(c => c !== cb); } };
    },
    _emit(name, data) { (listeners[name] ?? []).forEach(cb => cb(data)); },
  };
}

function fakeWindow() {
  const listeners = {};
  return {
    innerWidth: 1200, innerHeight: 800,
    addEventListener(name, cb) { (listeners[name] = listeners[name] ?? []).push(cb); },
    removeEventListener(name, cb) { listeners[name] = (listeners[name] ?? []).filter(c => c !== cb); },
    _emit(name, data) { (listeners[name] ?? []).forEach(cb => cb(data)); },
  };
}

function fakeDocument() {
  const listeners = {};
  return {
    visibilityState: 'visible',
    addEventListener(name, cb) { (listeners[name] = listeners[name] ?? []).push(cb); },
    removeEventListener(name, cb) { listeners[name] = (listeners[name] ?? []).filter(c => c !== cb); },
    _emit(name, data) { (listeners[name] ?? []).forEach(cb => cb(data)); },
  };
}

test('profile: APK — hardware-back, capacitor, touch, long-press', () => {
  const env = { capacitor: { isNativePlatform: () => true } };
  const p = detectControlProfile(env);
  assert.equal(p.platform, PLATFORMS.APK);
  assert.equal(p.input, INPUT_MODELS.TOUCH);
  assert.equal(p.navigation, NAVIGATION_MODELS.HARDWARE_BACK);
  assert.equal(p.lifecycle, LIFECYCLE_MODELS.CAPACITOR);
  assert.equal(p.contextAction, CONTEXT_ACTIONS.LONG_PRESS);
});

test('profile: WEB-M — history, address-bar-collapsing, touch', () => {
  const env = { matchMedia: (q) => ({ matches: q === '(pointer: coarse)' }) };
  const p = detectControlProfile(env);
  assert.equal(p.platform, PLATFORMS.WEB_MOBILE);
  assert.equal(p.viewport, VIEWPORT_MODELS.ADDRESS_BAR_COLLAPSING);
  assert.equal(p.navigation, NAVIGATION_MODELS.HISTORY);
  assert.equal(p.contextAction, CONTEXT_ACTIONS.LONG_PRESS);
});

test('profile: WEB-D — fixed-panel, keyboard, right-click', () => {
  const env = { matchMedia: () => ({ matches: false }) };
  const p = detectControlProfile(env);
  assert.equal(p.platform, PLATFORMS.WEB_DESKTOP);
  assert.equal(p.input, INPUT_MODELS.KEYBOARD);
  assert.equal(p.viewport, VIEWPORT_MODELS.FIXED_PANEL);
  assert.equal(p.contextAction, CONTEXT_ACTIONS.RIGHT_CLICK);
});

test('profile: EXT — override host', () => {
  const p = detectControlProfile({ host: 'extension' });
  assert.equal(p.platform, PLATFORMS.EXT);
  assert.equal(p.navigation, NAVIGATION_MODELS.EXTENSION_TAB);
  assert.equal(p.viewport, VIEWPORT_MODELS.EXTENSION_POPUP);
  assert.equal(p.input, INPUT_MODELS.KEYBOARD);
});

test('install: APK — backButton и pause/resume через Capacitor', () => {
  const capApp = fakeCapApp();
  const env = { capacitor: { isNativePlatform: () => true, Plugins: { App: capApp } } };
  const calls = [];
  const sys = installControlSystem(env, {
    onBack: () => calls.push('back'),
    onPause: () => calls.push('pause'),
    onResume: () => calls.push('resume'),
  });
  capApp._emit('backButton', {});
  capApp._emit('pause', {});
  capApp._emit('resume', {});
  assert.deepEqual(calls, ['back', 'pause', 'resume']);
  sys.uninstall();
  capApp._emit('backButton', {});
  assert.deepEqual(calls, ['back', 'pause', 'resume']);
});

test('install: WEB — popstate + visibilitychange', () => {
  const win = fakeWindow();
  const doc = fakeDocument();
  const env = { matchMedia: () => ({ matches: false }), window: win, document: doc };
  const calls = [];
  const sys = installControlSystem(env, {
    onBack: () => calls.push('back'),
    onPause: () => calls.push('pause'),
    onResume: () => calls.push('resume'),
  });
  win._emit('popstate', {});
  doc.visibilityState = 'hidden';
  doc._emit('visibilitychange', {});
  doc.visibilityState = 'visible';
  doc._emit('visibilitychange', {});
  assert.deepEqual(calls, ['back', 'pause', 'resume']);
  sys.uninstall();
  win._emit('popstate', {});
  assert.deepEqual(calls, ['back', 'pause', 'resume']);
});

test('install: EXT — нет history listener (extension-tab)', () => {
  const win = fakeWindow();
  const doc = fakeDocument();
  const env = { host: 'extension', window: win, document: doc };
  const calls = [];
  installControlSystem(env, { onBack: () => calls.push('back') });
  win._emit('popstate', {});
  assert.deepEqual(calls, []);
});

test('install: без env не падает', () => {
  assert.doesNotThrow(() => installControlSystem({}, {}));
});

test('viewport: WEB-M — usableHeight учитывает safe-area', () => {
  const env = {
    matchMedia: (q) => ({ matches: q === '(pointer: coarse)' }),
    window: { innerWidth: 400, innerHeight: 800 },
    safeAreaTop: 44, safeAreaBottom: 34,
  };
  const m = getViewportMetrics(env);
  assert.equal(m.profile, VIEWPORT_MODELS.ADDRESS_BAR_COLLAPSING);
  assert.equal(m.usableHeight, 722);
});

test('viewport: WEB-D — fixed-panel', () => {
  const env = { matchMedia: () => ({ matches: false }), window: { innerWidth: 1200, innerHeight: 800 } };
  assert.equal(getViewportMetrics(env).profile, VIEWPORT_MODELS.FIXED_PANEL);
});

test('viewport: без window → нули', () => {
  const m = getViewportMetrics({ matchMedia: () => ({ matches: false }) });
  assert.equal(m.width, 0);
  assert.equal(m.usableHeight, 0);
});