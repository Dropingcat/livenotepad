// www/js/shortcuts.js
// Клавиатурные сокращения. Чистая резолюция + инсталлер с uninstall.
import { detectControlProfile, INPUT_MODELS } from './control.js';

export const SHORTCUT_ACTIONS = Object.freeze({
  ESCAPE: 'escape',
  UNDO: 'undo',
  PREV_NOTE: 'prev-note',
  NEXT_NOTE: 'next-note',
  NEW_NOTE: 'new-note',
  TOGGLE_MONITOR: 'toggle-monitor',
  HELP: 'help',
});

const EDITABLE_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

export function isEditableTarget(target) {
  if (!target) return false;
  if (target.isContentEditable) return true;
  const tag = (target.tagName || '').toUpperCase();
  return EDITABLE_TAGS.has(tag);
}

export function resolveShortcut(profile, event, context = {}) {
  if (!profile || profile.input !== INPUT_MODELS.KEYBOARD) return null;
  const key = event?.key;
  if (!key) return null;

  const ctrl = !!(event.ctrlKey || event.metaKey);
  const shift = !!event.shiftKey;
  const editable = context.editing ?? isEditableTarget(event.target);

  // В режиме редактирования работаем только с Escape:
  // Ctrl+Z и стрелки должны оставаться нативными для textarea/input.
  if (editable) {
    return key === 'Escape' ? SHORTCUT_ACTIONS.ESCAPE : null;
  }

  if (ctrl && !shift && key.toLowerCase() === 'z') return SHORTCUT_ACTIONS.UNDO;
  if (ctrl && !shift && key.toLowerCase() === 'm') return SHORTCUT_ACTIONS.TOGGLE_MONITOR;
  if (key === 'Escape') return SHORTCUT_ACTIONS.ESCAPE;
  if (key === 'ArrowUp') return SHORTCUT_ACTIONS.PREV_NOTE;
  if (key === 'ArrowDown') return SHORTCUT_ACTIONS.NEXT_NOTE;
  if (!ctrl && !shift && key.toLowerCase() === 'n') return SHORTCUT_ACTIONS.NEW_NOTE;
  if (shift && key === '?') return SHORTCUT_ACTIONS.HELP;

  return null;
}

export function installShortcuts(env = {}, handlers = {}, getContext = () => ({})) {
  const profile = detectControlProfile(env);
  if (profile.input !== INPUT_MODELS.KEYBOARD) {
    return { active: false, uninstall() { /* no-op */ } };
  }

  const win = env.window ?? (typeof window !== 'undefined' ? window : null);
  if (!win?.addEventListener) {
    return { active: false, uninstall() { /* no-op */ } };
  }

  const onKey = (event) => {
    const ctx = getContext() ?? {};
    const action = resolveShortcut(profile, event, ctx);
    if (!action) return;
    if (typeof event.preventDefault === 'function') event.preventDefault();
    handlers[action]?.(event, ctx);
  };

  win.addEventListener('keydown', onKey);

  return {
    active: true,
    uninstall() {
      win.removeEventListener?.('keydown', onKey);
    },
  };
}