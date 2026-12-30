const FNV_OFFSET = 0x811c9dc5;
const FNV_PRIME = 0x01000193;

function fnv1a(str) {
  let h = FNV_OFFSET;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, FNV_PRIME);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

function isValidScope(value) {
  return value==='flow' || value==='archive';
}

function isValidRank(value) {
  return Number.isInteger(value) && value >= 0;
}

function isValidOrigin(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  if (typeof value.key !== 'string' || value.key.length === 0) return false;
  return value.createdAt === null || Number.isFinite(value.createdAt);
}

function legacyId(item) {
  return 'stk-' + fnv1a([item.key, item.label, item.color, item.main ? '1' : '0'].join('|'));
}

export function upgrade(items) {
  const seenIds = new Set();
  const maxRankByKey = new Map();

  for (const item of items) {
    if (item.id !== undefined && item.id !== null) {
      if (typeof item.id !== 'string' || item.id.length === 0) throw new Error('malformed id');
      if (seenIds.has(item.id)) throw new Error('duplicate id: ' + item.id);
      seenIds.add(item.id);
    }
    if (item.scope !== undefined && !isValidScope(item.scope)) throw new Error('malformed scope');
    if (item.origin !== undefined && !isValidOrigin(item.origin)) throw new Error('malformed origin');
    if (item.stackRank !== undefined) {
      if (!isValidRank(item.stackRank)) throw new Error('malformed stackRank');
      const current = maxRankByKey.get(item.key) ?? -1;
      if (item.stackRank > current) maxRankByKey.set(item.key, item.stackRank);
    }
  }

  const nextRankByKey = new Map();
  for (const [key, max] of maxRankByKey) nextRankByKey.set(key, max + 1);

  const result = [];
  for (const item of items) {
    const out = { ...item };

    if (out.id === undefined || out.id === null) {
      const base = legacyId(item);
      let id = base;
      let n = 1;
      while (seenIds.has(id)) {
        id = base + '-' + n;
        n += 1;
      }
      out.id = id;
      seenIds.add(id);
    }

    if (out.scope === undefined) out.scope = 'archive';
    if (out.origin === undefined) out.origin = { key: out.key, createdAt: null };
    if (out.stackRank === undefined) {
      out.stackRank = nextRankByKey.get(out.key) ?? 0;
      nextRankByKey.set(out.key, out.stackRank + 1);
    }

    result.push(out);
  }

  return result;
}

export function transfer(items, id, key) {
  const item = items.find((entry) => entry.id === id);
  if (item === undefined) throw new Error('item not found: ' + id);

  let max = -1;
  for (const entry of items) {
    if (entry.key === key && entry.id !== id && entry.stackRank !== undefined) {
      if (entry.stackRank > max) max = entry.stackRank;
    }
  }

  delete item.detached;
  item.key = key;
  item.stackRank = max + 1;
  return item;
}

export function stackAt(items, key) {
  return items
    .filter((entry) => !entry.detached && entry.key === key)
    .sort((a, b) => (b.stackRank ?? -1) - (a.stackRank ?? -1));
}
