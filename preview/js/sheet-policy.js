// www/js/sheet-policy.js
// Чистая политика капсул. Без DOM, без IndexedDB.

export function computeCollapseThreshold(S_struct) {
  const s = Number.isFinite(S_struct) ? Math.min(1, Math.max(0, S_struct)) : 0.5;
  return Math.round(4 + (1 - s) * 8);
}

export function partitionNotes(notes, opts = {}) {
  const {
    S_struct = 0.5,
    thetaSurface = 1.5,
    now = Date.now(),
    // В интеграции обязательно передавай computeSalience из adaptive-state.js.
    // Дефолт 0 = «нет срочных», все уйдут в капсулу — это корректно, но не для продакшена.
    salienceFn = () => 0,
  } = opts;

  const threshold = computeCollapseThreshold(S_struct);
  const list = Array.isArray(notes) ? notes : [];

  if (list.length < threshold) {
    return { threshold, surfaced: list.slice(), hidden: [], capsule: null };
  }

  const scored = list.map((note) => ({ note, w: salienceFn(note, { now }) }));
  const surfaced = scored.filter((x) => x.w > thetaSurface).map((x) => x.note);
  // Lossless-разбиение: всё, что не surfaced (включая NaN-вес), обязано попасть в hidden,
  // иначе заметка исчезает из списка и из капсулы одновременно.
  const hidden = scored.filter((x) => !(x.w > thetaSurface)).map((x) => x.note);

  return {
    threshold,
    surfaced,
    hidden,
    capsule: hidden.length > 0
      ? { count: hidden.length, notes: hidden, threshold }
      : null,
  };
}