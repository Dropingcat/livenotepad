// Жесты: чистые решатели намерения.
// Модуль не трогает DOM, не читает время и не имеет побочных эффектов:
// координаты, длительность и факт long-press передаются аргументами.
// Свайп влево — только «выполнено/снять», удаление живёт в меню.

export const GESTURE = Object.freeze({
  TAP_MAX_MS: 300,
  MOVE_THRESHOLD: 8,
  SWIPE_MIN: 60,
  SWIPE_MAX: 150,
  SHEET_SWIPE_MIN: 40
});

export function isLeftDrag(dx, dy) {
  return dx < 0 && -dx >= 1.5 * Math.abs(dy);
}

export function resolveTouchAction({ dx = 0, dy = 0, longPressed = false } = {}) {
  if (longPressed) return 'menu';
  return dx <= -GESTURE.SWIPE_MIN && isLeftDrag(dx, dy) ? 'toggle' : 'none';
}

export function resolveMouseAction({ button = 0, moved = false, durationMs = 0, longPressed = false } = {}) {
  if (button !== 0) return 'none';
  if (longPressed) return 'menu';
  if (moved) return 'none';
  return durationMs < GESTURE.TAP_MAX_MS ? 'toggle' : 'none';
}

export function placeMenu({ x, y, vw, vh, menuW, menuH, gap = 10, edge = 8 }) {
  const left = Math.max(edge, Math.min(x, vw - menuW - edge));
  let top = y + gap;
  if (top + menuH > vh - edge) top = y - menuH - gap;   // раскрыть вверх
  top = Math.max(edge, Math.min(top, vh - menuH - edge));
  return { left, top };
}

export function resolveSheetSwipe({ dx = 0, dy = 0 } = {}) {
  const ax = Math.abs(dx), ay = Math.abs(dy);
  if (ax < GESTURE.SHEET_SWIPE_MIN || ax <= ay) return 'none';
  return dx < 0 ? 'next' : 'prev';
}
