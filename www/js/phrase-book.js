const KEY = 'livenotepad.phrases.v1';
const MAX = 500;

export class PhraseBook {
  #map = new Map();
  #storage;
  #readonly = false;

  constructor(storage) {
    this.#storage = storage;
    let raw;
    try { raw=storage.getItem(KEY); } catch { this.#readonly=true; return; }
    if (raw == null || raw === '') return;
    try {
      const entries = JSON.parse(raw);
      if (!Array.isArray(entries)) throw 0;
      for (const [t, b] of entries) {
        if (typeof t !== 'string' || typeof b !== 'string') throw 0;
        this.#map.set(this.#norm(t), b);
      }
    } catch {
      this.#map.clear();
      this.#readonly = true;
    }
  }

  #norm(text) {
    return text.normalize('NFC').trim().toLowerCase().replace(/\s+/g, ' ');
  }

  #save() {
    if (this.#readonly) throw new Error('malformed phrase storage');
    this.#storage.setItem(KEY, JSON.stringify([...this.#map]));
  }

  remember(text, branchId) {
    const key = this.#norm(text);
    if (!this.#map.has(key) && this.#map.size >= MAX) throw new Error('phrase limit');
    this.#map.set(key, branchId);
    this.#save();
  }

  forget(text) {
    if (this.#map.delete(this.#norm(text))) this.#save();
  }

  match(text) {
    return this.#map.get(this.#norm(text)) ?? null;
  }

  list() {
    return [...this.#map];
  }
}
