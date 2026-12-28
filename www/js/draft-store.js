export const DRAFT_KEY = 'livenotepad.draft.v1';

export function loadDraft(storage) {
  try {
    const value = JSON.parse(storage.getItem(DRAFT_KEY));
    return typeof value === 'string' && value.trim() ? value.slice(0, 100000) : '';
  } catch { return ''; }
}

export function clearDraft(storage) {
  try {
    storage.removeItem(DRAFT_KEY);
    return true;
  } catch { return false; }
}

export function saveDraft(storage, text) {
  if (!text.trim()) return clearDraft(storage);
  try {
    storage.setItem(DRAFT_KEY, JSON.stringify(text));
    return true;
  } catch { return false; }
}

// Keep the exact value observed by this editor, including null for an empty store.
export function draftWriter(storage) {
  let seen;
  try { seen=storage.getItem(DRAFT_KEY); } catch { return () => false; }
  return text=>{
    try {
      if (storage.getItem(DRAFT_KEY)!==seen || (seen!==null && !loadDraft(storage))) return false;
      if (!saveDraft(storage,text)) return false;
      seen=storage.getItem(DRAFT_KEY);
      return true;
    } catch { return false; }
  };
}
