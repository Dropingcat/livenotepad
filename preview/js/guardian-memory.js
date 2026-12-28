// Хранитель: память реакций и избранные фразы (персист в storage).
export const MEMORY_KEY = 'lnPreview.guardianMemory';
export const REACTION_CAP = 50;
export const FAVORITES_LIMIT = 10;

export function emptyMemory() {
  return { reactions: [], favorites: [] };
}

export function recordReaction(memory, { type, phraseId, ts = Date.now() } = {}, cap = REACTION_CAP) {
  const base = memory && typeof memory === 'object' ? memory : emptyMemory();
  if (!type) return base;
  const reactions = [...(Array.isArray(base.reactions) ? base.reactions : []), { type: String(type), phraseId: phraseId ?? null, ts }];
  const trimmed = reactions.length > cap ? reactions.slice(reactions.length - cap) : reactions;
  return { ...base, reactions: trimmed, favorites: Array.isArray(base.favorites) ? base.favorites.slice() : [] };
}

export function addFavorite(memory, text, limit = FAVORITES_LIMIT) {
  const base = memory && typeof memory === 'object' ? memory : emptyMemory();
  const favs = Array.isArray(base.favorites) ? base.favorites.slice() : [];
  const t = String(text ?? '').trim();
  if (!t) return { ...base, favorites: favs, reactions: Array.isArray(base.reactions) ? base.reactions : [] };
  if (favs.includes(t)) return { ...base, favorites: favs, reactions: Array.isArray(base.reactions) ? base.reactions : [] };
  favs.push(t);
  const trimmed = favs.length > limit ? favs.slice(favs.length - limit) : favs;
  return { ...base, favorites: trimmed, reactions: Array.isArray(base.reactions) ? base.reactions : [] };
}

export function loadMemory(storage) {
  if (!storage || typeof storage.getItem !== 'function') return emptyMemory();
  try {
    const raw = storage.getItem(MEMORY_KEY);
    if (!raw) return emptyMemory();
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return emptyMemory();
    return {
      ...(parsed.neya ? { neya: { days: parsed.neya.days, lastDay: parsed.neya.lastDay } } : {}),
      reactions: Array.isArray(parsed.reactions) ? parsed.reactions : [],
      favorites: Array.isArray(parsed.favorites) ? parsed.favorites : [],
    };
  } catch (e) { return emptyMemory(); }
}

export function saveMemory(storage, memory) {
  if (!storage || typeof storage.setItem !== 'function') return false;
  try { storage.setItem(MEMORY_KEY, JSON.stringify(memory || emptyMemory())); return true; } catch (e) { return false; }
}
