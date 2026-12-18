// LLM-клиент хранителя: ключ (runtime > файл), только агрегаты в payload, PII-фильтр,
// таймаут, кэш по хэшу, fallback (null → шаблоны). Без сети при отсутствии ключа/офлайне.

export const REPLY_LIMIT = 120;
export const TIMEOUT_MS = 6500; // измеренная задержка cloud.ru 2.7–4.4 с; 2000 отбрасывала все ответы
export const CACHE_KEY = 'livenotepad.guardianLlmCache';
export const KEY_FILE_GLOBAL = 'GUARDIAN_KEY_FILE';
export const CLOUD_URL = 'https://foundation-models.api.cloud.ru/v1/chat/completions';
export const CLOUD_MODEL = 'GigaChat/GigaChat-4-708B-A41';

export function decodeKey(b64) {
  const s = typeof b64 === 'string' ? b64.trim() : '';
  if (!s) return '';
  try {
    if (typeof atob === 'function') return atob(s);
    if (typeof Buffer !== 'undefined') return Buffer.from(s, 'base64').toString('utf8');
  } catch (e) { return ''; }
  return '';
}

// Приоритет: ключ, введённый в приложении (runtime) > ключ из файла сайта (base64).
export function resolveKey(runtimeKey, fileKeyB64) {
  const r = typeof runtimeKey === 'string' ? runtimeKey.trim() : '';
  if (r) return r;
  const f = decodeKey(fileKeyB64);
  return f ? f : null;
}

export function buildPayload({ role = 'listik', digest = {}, time = null, locale = 'ru' } = {}) {
  const d = digest && typeof digest === 'object' ? digest : {};
  const byBranch = d.byBranch && typeof d.byBranch === 'object' ? d.byBranch : {};
  return {
    role: String(role),
    locale: String(locale),
    time: time || null,
    counts: {
      added: Number(d.added) || 0,
      completed: Number(d.completed) || 0,
      overdue: Number(d.overdue) || 0,
    },
    branches: Object.keys(byBranch).sort(),
    topBranch: d.topBranch ?? null,
  };
}

export function scrubPII(text) {
  let s = String(text ?? '');
  s = s.replace(/\b\d{4}[ -]?\d{4}[ -]?\d{4}[ -]?\d{4}\b/g, '**** **** **** ****');
  s = s.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '…@…');
  s = s.replace(/\+?\d[\d\s()-]{7,}\d/g, '+7 ***');
  return s;
}

export function trimReply(text, limit = REPLY_LIMIT) {
  const s = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (s.length <= limit) return s;
  let out = '';
  let units = 0;
  for (const ch of s) {
    if (units + ch.length > limit) break;
    out += ch;
    units += ch.length;
  }
  const sp = out.lastIndexOf(' ');
  if (sp > limit * 0.5) out = out.slice(0, sp);
  return out.trim();
}

function stableStringify(v) {
  if (Array.isArray(v)) return '[' + v.map(stableStringify).join(',') + ']';
  if (v && typeof v === 'object') {
    return '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + stableStringify(v[k])).join(',') + '}';
  }
  return JSON.stringify(v);
}

export function cacheKeyFor(payload) {
  const s = stableStringify(payload);
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return h.toString(16);
}

function readCache(storage) {
  try {
    const raw = storage && typeof storage.getItem === 'function' ? storage.getItem(CACHE_KEY) : null;
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (e) { return {}; }
}

function writeCache(storage, map) {
  try { if (storage && typeof storage.setItem === 'function') storage.setItem(CACHE_KEY, JSON.stringify(map)); } catch (e) { /* no-op */ }
}

export function clearCache(storage) {
  try { if (storage && typeof storage.removeItem === 'function') storage.removeItem(CACHE_KEY); } catch (e) { /* no-op */ }
}

const ROLE_VOICE = {
  listik: 'тёплый и спокойный, как листок на окне',
  cat: 'лениво-мурлыкающий, с лёгкой иронией',
  crow: 'деловитый и стрекочущий, короткими репликами',
  dog: 'радостный и поддерживающий, с хвостом-вилянием в голосе',
};

export function systemPromptFor(role = 'listik') {
  const voice = ROLE_VOICE[role] || ROLE_VOICE.listik;
  return [
    'Ты — маленький спутник «Живого блокнота», живёшь в углу экрана и говоришь от себя.',
    `Твой характер: ${voice}.`,
    'Скажи ОДНУ короткую живую фразу по-русски, до 90 символов, без разметки и кавычек.',
    'Правила: не перечисляй цифры списком; не упоминай нули и «сделано 0»;',
    'не пиши «+6» и «1 просрочена» — говори по-человечески («шесть новых», «одна просрочена»);',
    'ветки называй словами из данных (работа, быт, люди, здоровье, учёба);',
    'не выдумывай факты, используй только агрегаты; не задавай вопросов и не предлагай меню.',
  ].join(' ');
}

export function buildCloudRequest(payload, key) {
  const role = payload && payload.role ? String(payload.role) : 'listik';
  const counts = (payload && payload.counts) || {};
  const ctx = {
    added: Number(counts.added) || 0,
    completed: Number(counts.completed) || 0,
    overdue: Number(counts.overdue) || 0,
    branches: Array.isArray(payload && payload.branches) ? payload.branches.slice(0, 10) : [],
    topBranch: payload && payload.topBranch ? String(payload.topBranch) : null,
    time: payload && payload.time ? String(payload.time) : null,
  };
  return {
    method: 'POST',
    // content-type намеренно safelisted: облако в preflight разрешает только Authorization/X-Title,
    // с application/json браузер режет запрос («Failed to fetch»), с text/plain — 200 (проверено живьём).
    headers: { 'content-type': 'text/plain;charset=UTF-8', authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model: CLOUD_MODEL,
      messages: [
        { role: 'system', content: systemPromptFor(role) },
        { role: 'user', content: JSON.stringify(ctx) },
      ],
      temperature: 0.7,
      max_tokens: 60,
    }),
  };
}

export async function fetchGuardianReply({
  payload, key, fetchImpl, storage = null, now = Date.now(),
  timeoutMs = TIMEOUT_MS, ttlMs = 6 * 3600 * 1000, offline = false,
  endpoint = CLOUD_URL, mode = null,
} = {}) {
  if (!key) return null;
  if (offline) return null;
  if (typeof fetchImpl !== 'function') return null;

  const ck = cacheKeyFor(payload);
  const cache = readCache(storage);
  const hit = cache[ck];
  if (hit && Number.isFinite(hit.ts) && Number.isFinite(now) && now - hit.ts >= 0 && now - hit.ts < ttlMs && typeof hit.text === 'string') {
    return hit.text;
  }

  let controller = null;
  try { if (typeof AbortController !== 'undefined') controller = new AbortController(); } catch (e) { controller = null; }
  let timer = null;
  let settled = false;
  const timeoutPromise = new Promise((resolve) => {
    timer = setTimeout(() => {
      settled = true;
      try { if (controller) controller.abort(); } catch (e) { /* no-op */ }
      resolve(null);
    }, Math.max(1, Number(timeoutMs) || TIMEOUT_MS));
  });

  try {
    const isProxy = mode === 'proxy' || (mode !== 'cloud' && typeof endpoint === 'string' && endpoint.startsWith('/'));
    const reqInit = isProxy
      ? {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-guardian-key': String(key) },
        body: JSON.stringify(payload),
        signal: controller ? controller.signal : undefined,
      }
      : { ...buildCloudRequest(payload, key), signal: controller ? controller.signal : undefined };

    const doFetch = Promise.resolve(fetchImpl(endpoint, reqInit)).then(async (res) => {
      if (settled) return null;
      if (!res || !res.ok) return null;
      let data = null;
      try { data = await res.json(); } catch (e) { return null; }
      const raw = isProxy
        ? (data && typeof data.text === 'string' ? data.text : '')
        : (data && data.choices && data.choices[0] && data.choices[0].message && typeof data.choices[0].message.content === 'string' ? data.choices[0].message.content : '');
      const text = trimReply(raw);
      if (!text) return null;
      if (settled) return null;
      const map = readCache(storage);
      map[ck] = { text, ts: now };
      writeCache(storage, map);
      return text;
    });

    const result = await Promise.race([doFetch, timeoutPromise]);
    return result ?? null;
  } catch (e) {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}
