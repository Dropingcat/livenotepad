// www/js/capsule-ui.js
// Чистое состояние аккордеона капсулы. Без DOM, без IndexedDB.

export function initialCapsuleState() {
  return {
    open: false,
    branchKey: null,
    openedAt: null,
    appearedAt: null,        // когда капсула впервые появилась (для UNDO_AUTO_COLLAPSE)
    appearedBranchKey: null,
  };
}

export function toggleCapsule(state, branchKey, now = Date.now()) {
  if (state.open && state.branchKey === branchKey) {
    return { ...state, open: false, branchKey: null, openedAt: null };
  }
  // Открытие сбрасывает appearedAt: повторное «развернуть» не должно
  // снова стрелять UNDO_AUTO_COLLAPSE.
  return {
    ...state,
    open: true,
    branchKey,
    openedAt: now,
    appearedAt: null,
    appearedBranchKey: null,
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
    return { ...state, appearedAt: now, appearedBranchKey: branchKey ?? null };
  }
  if (!isVisible) {
    return { ...state, appearedAt: null, appearedBranchKey: null };
  }
  return state;
}

export function shouldEmitUndo(state, now = Date.now(), windowMs = 30000) {
  if (state.appearedAt == null) return false;
  return (now - state.appearedAt) <= windowMs;
}