// www/js/capsule-ui.js
// Чистое состояние аккордеона капсулы. Без DOM, без IndexedDB.

export function initialCapsuleState() {
  return {
    open: false,
    branchKey: null,
    openedAt: null,
    appearedAt: null,
    appearedBranchKey: null,
    ignoreEmitted: false,
  };
}

export function toggleCapsule(state, branchKey, now = Date.now()) {
  if (state.open && state.branchKey === branchKey) {
    return { ...state, open: false, branchKey: null, openedAt: null };
  }
  return {
    ...state,
    open: true,
    branchKey,
    openedAt: now,
    appearedAt: null,
    // appearedBranchKey НЕ очищаем: он отслеживает видимость капсулы,
    // а не открытость аккордеона. Иначе следующий render посчитает это
    // новым появлением и снова покажет тост.
  };
}

export function closeCapsuleOnSheetChange(state, activeKey) {
  if (state.open && state.branchKey !== activeKey) {
    return { ...state, open: false, branchKey: null, openedAt: null };
  }
  return state;
}

export function trackCapsuleAppearance(state, hasCapsule, branchKey, now = Date.now()) {
  const wasVisible = state.appearedBranchKey !== null;
  const isVisible = hasCapsule === true;

  if (!wasVisible && isVisible) {
    return {
      ...state,
      appearedAt: now,
      appearedBranchKey: branchKey ?? null,
      ignoreEmitted: false,
    };
  }
  if (!isVisible) {
    return { ...state, appearedAt: null, appearedBranchKey: null, ignoreEmitted: false };
  }
  return state;
}

export function shouldEmitUndo(state, now = Date.now(), windowMs = 30000) {
  if (state.appearedAt == null) return false;
  return (now - state.appearedAt) <= windowMs;
}

export function shouldEmitIgnore(state, now = Date.now(), windowMs = 30000) {
  if (state.appearedAt == null) return false;
  if (state.ignoreEmitted) return false;
  return (now - state.appearedAt) > windowMs;
}

export function markIgnoreEmitted(state) {
  return { ...state, ignoreEmitted: true };
}