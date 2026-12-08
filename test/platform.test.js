import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PLATFORMS, detectPlatform, getPlatform, hapticLight, shareText,
  safeAreaInsets, applyPlatformClass,
} from '../www/js/platform.js';

test('detectPlatform: apk через Capacitor', () => {
  const env = { capacitor: { isNativePlatform: () => true } };
  assert.equal(detectPlatform(env), PLATFORMS.APK);
});

test('detectPlatform: web-mobile через coarse pointer', () => {
  const env = { matchMedia: (q) => ({ matches: q === '(pointer: coarse)' }) };
  assert.equal(detectPlatform(env), PLATFORMS.WEB_MOBILE);
});

test('detectPlatform: web-desktop по умолчанию', () => {
  const env = { matchMedia: () => ({ matches: false }) };
  assert.equal(detectPlatform(env), PLATFORMS.WEB_DESKTOP);
});

test('detectPlatform: apk приоритетнее matchMedia', () => {
  const env = {
    capacitor: { isNativePlatform: () => true },
    matchMedia: (q) => ({ matches: q === '(pointer: coarse)' }),
  };
  assert.equal(detectPlatform(env), PLATFORMS.APK);
});

test('getPlatform: без env не падает', () => {
  assert.ok(typeof getPlatform() === 'string');
});

test('hapticLight: использует hapticFn', () => {
  let called = 0;
  const env = { hapticFn: () => { called++; } };
  assert.equal(hapticLight(env), true);
  assert.equal(called, 1);
});

test('hapticLight: false без API', () => {
  assert.equal(hapticLight({}), false);
});

test('hapticLight: через Capacitor.Haptics', () => {
  let called = 0;
  const env = {
    capacitor: { Plugins: { Haptics: { impact: () => { called++; } } } },
  };
  assert.equal(hapticLight(env), true);
  assert.equal(called, 1);
});

test('shareText: navigator.share', async () => {
  const env = {
    navigator: { share: async (d) => { env._shared = d; } },
  };
  const r = await shareText('hi', env);
  assert.equal(r.ok, true);
  assert.equal(r.via, 'share');
  assert.deepEqual(env._shared, { text: 'hi' });
});

test('shareText: fallback на clipboard', async () => {
  const env = {
    navigator: { clipboard: { writeText: async (t) => { env._copied = t; } } },
  };
  const r = await shareText('hi', env);
  assert.equal(r.ok, true);
  assert.equal(r.via, 'clipboard');
  assert.equal(env._copied, 'hi');
});

test('shareText: без API -> ok false', async () => {
  const r = await shareText('hi', { navigator: {} });
  assert.equal(r.ok, false);
  assert.equal(r.via, 'none');
});

test('safeAreaInsets: читает CSS-переменные', () => {
  const env = {
    documentElement: {},
    getComputedStyle: () => ({
      getPropertyValue: (name) => {
        if (name === '--safe-area-top') return '44px';
        if (name === '--safe-area-bottom') return '34px';
        return '0px';
      },
    }),
  };
  const insets = safeAreaInsets(env);
  assert.equal(insets.top, 44);
  assert.equal(insets.bottom, 34);
  assert.equal(insets.left, 0);
});

test('safeAreaInsets: без env -> нули', () => {
  const insets = safeAreaInsets({});
  assert.deepEqual(insets, { top: 0, right: 0, bottom: 0, left: 0 });
});

test('applyPlatformClass: ставит класс web-desktop', () => {
  const classes = new Set();
  const html = {
    classList: {
      add: (c) => classes.add(c),
      remove: (...cs) => cs.forEach(c => classes.delete(c)),
    },
  };
  const env = {
    capacitor: { isNativePlatform: () => false },
    matchMedia: () => ({ matches: false }),
    documentElement: html,
  };
  const p = applyPlatformClass(env);
  assert.equal(p, PLATFORMS.WEB_DESKTOP);
  assert.ok(classes.has('platform-web-desktop'));
});

test('applyPlatformClass: снимает старые классы', () => {
  const classes = new Set(['platform-web-mobile']);
  const html = {
    classList: {
      add: (c) => classes.add(c),
      remove: (...cs) => cs.forEach(c => classes.delete(c)),
    },
  };
  const env = {
    capacitor: { isNativePlatform: () => true },
    documentElement: html,
  };
  applyPlatformClass(env);
  assert.ok(!classes.has('platform-web-mobile'));
  assert.ok(classes.has('platform-apk'));
});