import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SHORTCUT_ACTIONS, isEditableTarget, resolveShortcut, installShortcuts,
} from '../www/js/shortcuts.js';
import { INPUT_MODELS } from '../www/js/control.js';

const keyboard = { input: INPUT_MODELS.KEYBOARD };
const touch = { input: INPUT_MODELS.TOUCH };

function fakeWindow() {
  const listeners = {};
  return {
    addEventListener(name, cb) { (listeners[name] = listeners[name] ?? []).push(cb); },
    removeEventListener(name, cb) { listeners[name] = (listeners[name] ?? []).filter(c => c !== cb); },
    _emit(name, event) { (listeners[name] ?? []).forEach(cb => cb(event)); },
  };
}

test('resolve: нет профиля → null', () => {
  assert.equal(resolveShortcut(null, { key: 'Escape' }), null);
});

test('resolve: touch-профиль игнорирует клавиатуру', () => {
  assert.equal(resolveShortcut(touch, { key: 'Escape' }), null);
  assert.equal(resolveShortcut(touch, { key: 'z', ctrlKey: true }), null);
});

test('resolve: Escape → ESCAPE', () => {
  assert.equal(resolveShortcut(keyboard, { key: 'Escape' }), SHORTCUT_ACTIONS.ESCAPE);
});

test('resolve: Ctrl+Z → UNDO', () => {
  assert.equal(
    resolveShortcut(keyboard, { key: 'z', ctrlKey: true }),
    SHORTCUT_ACTIONS.UNDO
  );
});

test('resolve: Cmd+Z (meta) → UNDO', () => {
  assert.equal(
    resolveShortcut(keyboard, { key: 'z', metaKey: true }),
    SHORTCUT_ACTIONS.UNDO
  );
});

test('resolve: Ctrl+Shift+Z не маппится (redo не заявлен)', () => {
  assert.equal(
    resolveShortcut(keyboard, { key: 'z', ctrlKey: true, shiftKey: true }),
    null
  );
});

test('resolve: ArrowUp/ArrowDown', () => {
  assert.equal(resolveShortcut(keyboard, { key: 'ArrowUp' }), SHORTCUT_ACTIONS.PREV_NOTE);
  assert.equal(resolveShortcut(keyboard, { key: 'ArrowDown' }), SHORTCUT_ACTIONS.NEXT_NOTE);
});

test('resolve: n → NEW_NOTE, но не Ctrl+n', () => {
  assert.equal(resolveShortcut(keyboard, { key: 'n' }), SHORTCUT_ACTIONS.NEW_NOTE);
  assert.equal(resolveShortcut(keyboard, { key: 'n', ctrlKey: true }), null);
});

test('resolve: Ctrl+M → TOGGLE_MONITOR', () => {
  assert.equal(
    resolveShortcut(keyboard, { key: 'm', ctrlKey: true }),
    SHORTCUT_ACTIONS.TOGGLE_MONITOR
  );
});

test('resolve: ? (shift+/) → HELP', () => {
  assert.equal(
    resolveShortcut(keyboard, { key: '?', shiftKey: true }),
    SHORTCUT_ACTIONS.HELP
  );
});

test('resolve: неизвестная клавиша → null', () => {
  assert.equal(resolveShortcut(keyboard, { key: 'q' }), null);
});

test('resolve: editable target — только Escape', () => {
  const target = { tagName: 'TEXTAREA' };
  assert.equal(
    resolveShortcut(keyboard, { key: 'Escape', target }),
    SHORTCUT_ACTIONS.ESCAPE
  );
  assert.equal(resolveShortcut(keyboard, { key: 'z', ctrlKey: true, target }), null);
  assert.equal(resolveShortcut(keyboard, { key: 'ArrowUp', target }), null);
  assert.equal(resolveShortcut(keyboard, { key: 'n', target }), null);
});

test('isEditableTarget: contentEditable', () => {
  assert.equal(isEditableTarget({ isContentEditable: true }), true);
  assert.equal(isEditableTarget({ tagName: 'DIV' }), false);
  assert.equal(isEditableTarget(null), false);
});

test('install: touch-профиль → active false, listener не навешан', () => {
  const win = fakeWindow();
  const env = { matchMedia: (q) => ({ matches: q === '(pointer: coarse)' }), window: win };
  const sys = installShortcuts(env, {});
  assert.equal(sys.active, false);
  assert.doesNotThrow(() => sys.uninstall());
});

test('install: keyboard-профиль → active true', () => {
  const win = fakeWindow();
  const env = { matchMedia: () => ({ matches: false }), window: win };
  const sys = installShortcuts(env, {});
  assert.equal(sys.active, true);
});

test('install: Escape вызывает handler и preventDefault', () => {
  const win = fakeWindow();
  const env = { matchMedia: () => ({ matches: false }), window: win };
  let called = 0;
  let prevented = false;
  installShortcuts(env, {
    [SHORTCUT_ACTIONS.ESCAPE]: () => { called++; },
  });
  win._emit('keydown', {
    key: 'Escape',
    preventDefault: () => { prevented = true; },
  });
  assert.equal(called, 1);
  assert.equal(prevented, true);
});

test('install: uninstall снимает listener', () => {
  const win = fakeWindow();
  const env = { matchMedia: () => ({ matches: false }), window: win };
  let called = 0;
  const sys = installShortcuts(env, {
    [SHORTCUT_ACTIONS.ESCAPE]: () => { called++; },
  });
  win._emit('keydown', { key: 'Escape' });
  sys.uninstall();
  win._emit('keydown', { key: 'Escape' });
  assert.equal(called, 1);
});

test('install: getContext.editing блокирует Ctrl+Z', () => {
  const win = fakeWindow();
  const env = { matchMedia: () => ({ matches: false }), window: win };
  let called = 0;
  installShortcuts(
    env,
    { [SHORTCUT_ACTIONS.UNDO]: () => { called++; } },
    () => ({ editing: true })
  );
  win._emit('keydown', { key: 'z', ctrlKey: true });
  assert.equal(called, 0);
});