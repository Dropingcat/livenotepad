// Локальный прокси хранителя: держит ключ GigaChat в env (никогда в браузере/репо),
// принимает только агрегаты (role/counts/branches/time/locale), отвечает { text } ≤120 символов.
// Запуск: CLOUDRU_FOUNDATION_MODELS_API_KEY=... node scripts/guardian-proxy.mjs [port]
import http from 'node:http';
import { scrubPII, trimReply, REPLY_LIMIT } from '../www/js/guardian-llm.js';

const PORT = Number(process.argv[2]) || 18790;
const API_URL = process.env.CLOUDRU_BASE_URL || 'https://foundation-models.api.cloud.ru/v1/chat/completions';
const MODEL = process.env.CLOUDRU_MODEL || 'GigaChat/GigaChat-4-708B-A41';
const KEY = process.env.CLOUDRU_FOUNDATION_MODELS_API_KEY || '';
const TIMEOUT_MS = 2000;

const ROLE_SYSTEM = {
  listik: 'Ты мягкий добрый спутник-листик «Живого блокнота».',
  cat: 'Ты ленивая мурлычущая кошка-спутник «Живого блокнота».',
  crow: 'Ты саркастичная ворона-спутник «Живого блокнота».',
  dog: 'Ты бодрый поддерживающий пёс-спутник «Живого блокнота».',
};

export function buildMessages(body) {
  const role = ROLE_SYSTEM[body && body.role] ? body.role : 'listik';
  const counts = (body && body.counts) || {};
  const ctx = {
    added: Number(counts.added) || 0,
    completed: Number(counts.completed) || 0,
    overdue: Number(counts.overdue) || 0,
    branches: Array.isArray(body && body.branches) ? body.branches.slice(0, 10) : [],
    topBranch: body && body.topBranch ? String(body.topBranch) : null,
    time: body && body.time ? String(body.time) : null,
  };
  return [
    { role: 'system', content: `${ROLE_SYSTEM[role]} Отвечай 1–2 короткими фразами по-русски, до ${REPLY_LIMIT} символов, без списков и без разметки. Используй только агрегаты: добавлено, завершено, просрочено, ветки, время суток.` },
    { role: 'user', content: scrubPII(JSON.stringify(ctx)) },
  ];
}

const server = http.createServer((req, res) => {
  const send = (code, obj) => {
    const data = JSON.stringify(obj);
    res.writeHead(code, { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'content-length': Buffer.byteLength(data) });
    res.end(data);
  };
  if (req.method === 'GET' && req.url === '/health') return send(200, { ok: true, hasKey: !!KEY });
  if (req.method !== 'POST' || req.url !== '/api/guardian/reply') return send(404, { error: 'not-found' });
  if (!KEY) return send(503, { error: 'no-key' });

  let raw = '';
  req.on('data', (chunk) => { raw += chunk; if (raw.length > 16384) req.destroy(); });
  req.on('end', async () => {
    let body = {};
    try { body = JSON.parse(raw || '{}'); } catch (e) { return send(400, { error: 'bad-json' }); }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const resp = await fetch(API_URL, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${KEY}` },
        body: JSON.stringify({ model: MODEL, messages: buildMessages(body), temperature: 0.7, max_tokens: 80 }),
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!resp.ok) return send(502, { error: 'upstream-' + resp.status });
      const data = await resp.json();
      const msg = data && data.choices && data.choices[0] && data.choices[0].message;
      const text = trimReply(msg && msg.content ? msg.content : '');
      if (!text) return send(502, { error: 'empty' });
      return send(200, { text });
    } catch (e) {
      clearTimeout(timer);
      return send(504, { error: e && e.name === 'AbortError' ? 'timeout' : 'upstream-fail' });
    }
  });
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`guardian-proxy on http://127.0.0.1:${PORT} hasKey=${!!KEY}`);
});
