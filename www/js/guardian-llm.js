// LLM-клиент хранителя: ключ (runtime > файл), только агрегаты в payload, PII-фильтр,
// таймаут, кэш по хэшу, fallback (null → шаблоны). Без сети при отсутствии ключа/офлайне.

export const REPLY_LIMIT = 120;
export const TIMEOUT_MS = 6500;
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
    streakDays: Number(d.streakDays) || 0,
    maxOverdueDays: Number(d.maxOverdueDays) || 0,
    weekCompleted: Number(d.weekCompleted) || 0,
    favoriteBranch: d.favoriteBranch ? String(d.favoriteBranch) : null,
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

// Регистры роли: один характер, но разная подача по времени и тревоге.
export const ROLE_REGISTERS = {
  neya: {
    morning: 'Нея, застенчивая нейросеть, робко выглядываешь из-за листа',
    day: 'Нея, лукавая нейросеть, с улыбкой предлагаешь маленькую хитрость',
    evening: 'Нея, сонная нейросеть, тихо и тепло подводишь итог дня',
    concern: 'Нея, заботливая нейросеть, предлагаешь один лёгкий шаг без укоров и шуток',
  },
  listik: {
    morning: 'бодрый и светлый, как утренний лист на стекле',
    day: 'спокойный и собранный',
    evening: 'тёплый и тихий, как лампа в углу',
    concern: 'мягко заботливый, без упрёка',
  },
  cat: {
    morning: 'сонно-довольный, только проснулся',
    day: 'лениво-мурлыкающий с лёгкой иронией',
    evening: 'мурлычет тише, ближе к ночи',
    concern: 'заботливо-ворчливый, но добрый',
  },
  crow: {
    morning: 'деловито-бодрый, всё по полочкам',
    day: 'стрекочущий короткими репликами',
    evening: 'негромко подводит итог дня',
    concern: 'строго, но по делу',
  },
  dog: {
    morning: 'радостно-виляющий, день только начался',
    day: 'поддерживающий и энергичный',
    evening: 'уставший, но преданный',
    concern: 'беспокоится и подталкивает мягко',
  },
};

export function pickRegister({ now = Date.now(), overdue = 0, maxOverdueDays = 0 } = {}) {
  if (overdue > 0 && maxOverdueDays >= 2) return 'concern';
  const h = new Date(now).getHours();
  if (h >= 5 && h < 12) return 'morning';
  if (h >= 12 && h < 18) return 'day';
  return 'evening';
}

const characters = {
  neya: 'Нея, застенчивая и чуть хитрая нейросеть. Говори от женского лица, иногда выдавай свой маленький секрет.',
  listik: 'Листик, тихий хранитель бумажного блокнота. Замечай мелочи на полях, избегай назиданий.',
  cat: 'Кошка. Говори от женского лица, с кошачьим достоинством и сухим юмором. Не начинай каждую реплику с мяу.',
  crow: 'Ворона. Говори от женского лица. Подмечай детали с остроумием и лёгкой иронией, без насмешек.',
  dog: 'Пёс. Ты азартный напарник, охотно берёшься за одно дело вместе с хозяином, без команд и лая.'
};

export function systemPromptFor(role = 'listik', ctx = {}) {
  const reg = pickRegister(ctx);
  const voice = (ROLE_REGISTERS[role] && ROLE_REGISTERS[role][reg]) || ROLE_REGISTERS.listik[reg] || ROLE_REGISTERS.listik.evening;
  const hints = [];
  if (Number(ctx.streakDays) >= 2) hints.push(`серия из ${ctx.streakDays} дней подряд`);
  if (ctx.favoriteBranch) hints.push(`любимая ветка недели — ${ctx.favoriteBranch}`);
  if (Number(ctx.maxOverdueDays) >= 2) hints.push(`самая старая просрочка тянется ${ctx.maxOverdueDays} дн.`);
  return [
    characters[role] || characters.listik,
    `Ты — спутник «Живого блокнота», сейчас ты ${voice}.`,
    'Ответь ОДНОЙ живой фразой по-русски до 90 символов, без разметки, без рассуждений.',
    'Не перечисляй цифры и нули, не пиши «+N»: говори словами («шесть новых», «одна просрочена»).',
    hints.length ? `Можно мягко упомянуть одно: ${hints.join('; ')}.` : '',
    'Не пересказывай статистику. Не придумывай содержание дел или их выполнение. Без канцелярита, штампов, меню и отчётов.',
    'Ветки называй словами из данных. Только агрегаты, без вопросов и меню.',
  ].filter(Boolean).join(' ');
}

const examples = {
  neya:'Я тут… случайно придумала, как начать с приятного. Совершенно случайно.',
  listik:'Я придержу уголок страницы, пока ты собираешься с мыслями.',
  cat:'Я убрала лапу с твоего списка. Ненадолго.',
  crow:'С верхней ветки хорошо видно, что половина срочного умеет ждать.',
  dog:'Хвост уже у двери. Пойдём вместе, хотя бы до первой галочки!'
};

export function buildCloudRequest(payload, key, profile={}) {
  const role = payload && payload.role ? String(payload.role) : 'listik';
  const counts = (payload && payload.counts) || {};
  const ctx = {
    added: Number(counts.added) || 0,
    completed: Number(counts.completed) || 0,
    overdue: Number(counts.overdue) || 0,
    branches: Array.isArray(payload && payload.branches) ? payload.branches.slice(0, 10) : [],
    topBranch: payload && payload.topBranch ? String(payload.topBranch) : null,
    time: payload && payload.time ? String(payload.time) : null,
    streakDays: Number(payload && payload.streakDays) || 0,
    maxOverdueDays: Number(payload && payload.maxOverdueDays) || 0,
    weekCompleted: Number(payload && payload.weekCompleted) || 0,
    favoriteBranch: payload && payload.favoriteBranch ? String(payload.favoriteBranch) : null,
  };
  const scene = ctx.overdue ? 'Человек немного отстал от плана, поддержи его без давления.'
    : ctx.completed ? 'Человек продвинулся в делах. Порадуйся вместе с ним.'
    : ctx.added ? 'Человек записал планы. Поддержи перед началом.'
    : 'Человек открыл чистую страницу. Поприветствуй его.';
  return {
    method: 'POST', redirect:'error', credentials:'omit',
    // content-type намеренно safelisted: облако в preflight разрешает только Authorization/X-Title,
    // с application/json браузер режет запрос («Failed to fetch»), с text/plain — 200 (проверено живьём).
    headers: { 'content-type': 'text/plain;charset=UTF-8', authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model: profile.model??CLOUD_MODEL,
      messages: [
        { role: 'system', content: systemPromptFor(role, { overdue: ctx.overdue, maxOverdueDays: ctx.maxOverdueDays, streakDays: ctx.streakDays, favoriteBranch: ctx.favoriteBranch }) },
        { role:'user', content: 'Время: '+(ctx.time || 'день')+'. '+scene+' Скажи мне одну короткую реплику от первого лица, как персонаж. Пример интонации: «'+(examples[role] || examples.listik)+'» Придумай другую фразу. Без чисел, статистики, кавычек и пояснений.' },
      ],
      temperature: profile.temperature??0.9,
      max_tokens: 160,
    }),
  };
}

export async function fetchGuardianReply({
  payload, key, fetchImpl, storage = null, now = Date.now(),
  timeoutMs = TIMEOUT_MS, ttlMs = 6 * 3600 * 1000, offline = false,
  endpoint = CLOUD_URL, mode = null, profile={}, onCache=()=>{},
} = {}) {
  if (!key) return null;
  if (offline) return null;
  if (typeof fetchImpl !== 'function') return null;

  const ck = cacheKeyFor(payload);
  const cache = readCache(storage);
  const hit = cache[ck];
  if (hit && Number.isFinite(hit.ts) && Number.isFinite(now) && now - hit.ts >= 0 && now - hit.ts < ttlMs && typeof hit.text === 'string') {
    onCache();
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
      : { ...buildCloudRequest(payload, key, profile), signal: controller ? controller.signal : undefined };

    const doFetch = Promise.resolve(fetchImpl(endpoint, reqInit)).then(async (res) => {
      if (settled) return null;
      if (!res || !res.ok) return null;
      let data = null;
      try { data = await res.json(); } catch (e) { return null; }
      const raw = isProxy
        ? (data && typeof data.text === 'string' ? data.text : '')
        : (data && data.choices && data.choices[0] && data.choices[0].message && typeof data.choices[0].message.content === 'string' ? data.choices[0].message.content : '');
      if (!isProxy && data?.choices?.[0]?.finish_reason === 'length') return null;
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
