// Живой LLM-тест: ключ из .env (значение не печатается), прямой вызов cloud.ru,
// проверка кодирования base64 → декодирования (как на сайте) и лимита ответа.
// Запуск: node scripts/llm-live-check.mjs [path-to-env]
import { readFileSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { resolveKey, decodeKey, trimReply, REPLY_LIMIT } from '../www/js/guardian-llm.js';

const envPath = process.argv[2] || process.env.HERMES_PROFILE_ENV || path.join(os.homedir(), 'AppData/Local/hermes/profiles/alisa/.env');
const API_URL = 'https://foundation-models.api.cloud.ru/v1/chat/completions';
const MODEL = 'GigaChat/GigaChat-4-708B-A41';

function readEnvKey(path) {
  try {
    const text = readFileSync(path, 'utf8');
    for (const line of text.split(/\r?\n/)) {
      const m = line.match(/^\s*CLOUDRU_FOUNDATION_MODELS_API_KEY\s*=\s*(.+)\s*$/);
      if (m) return m[1].replace(/^["']|["']$/g, '');
    }
  } catch (e) { /* no-op */ }
  return '';
}

async function callLLM(key, label) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12000);
  const started = Date.now();
  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${key}`, 'X-Title': 'livenotepad-live-check' },
      body: JSON.stringify({
        model: MODEL,
        messages: [
          { role: 'system', content: 'Ты коротко отвечаешь по-русски. Не больше 12 слов.' },
          { role: 'user', content: 'Скажи одну короткую фразу-приветствие для хранителя блокнота.' },
        ],
        temperature: 0.7,
        max_tokens: 40,
      }),
      signal: ctrl.signal,
    });
    clearTimeout(timer);
    const ms = Date.now() - started;
    if (!res.ok) {
      console.log(`LIVE_${label}|FAIL|http=${res.status}|ms=${ms}`);
      return { ok: false, status: res.status, ms };
    }
    const data = await res.json();
    const raw = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
    const text = trimReply(raw || '');
    const ok = typeof text === 'string' && text.length > 0 && text.length <= REPLY_LIMIT;
    console.log(`LIVE_${label}|${ok ? 'PASS' : 'FAIL'}|len=${text.length}|ms=${ms}|sample_len_ok=${text.length <= REPLY_LIMIT}`);
    return { ok, status: res.status, ms, len: text.length };
  } catch (e) {
    clearTimeout(timer);
    console.log(`LIVE_${label}|FAIL|error=${e && e.name === 'AbortError' ? 'timeout' : 'transport'}`);
    return { ok: false, error: String(e && e.name) };
  }
}

const key = readEnvKey(envPath);
console.log(`KEY_PRESENT|${key ? 'YES' : 'NO'}|len=${key.length}`);

if (!key) {
  console.log('LIVE_ABORT|no-key');
  process.exit(1);
}

// Проверка кодирования как на сайте: base64 → decodeKey → должен совпасть с ключом.
const b64 = Buffer.from(key, 'utf8').toString('base64');
const decoded = decodeKey(b64);
const encOk = decoded === key;
console.log(`ENC_ROUNDTRIP|${encOk ? 'PASS' : 'FAIL'}|b64_len=${b64.length}`);
console.log(`RESOLVE_PRIORITY|${resolveKey('runtime-key', b64) === 'runtime-key' ? 'PASS' : 'FAIL'}`);

const direct = await callLLM(key, 'DIRECT');
const viaB64 = await callLLM(decoded, 'VIA_B64');
const ok = encOk && direct.ok && viaB64.ok;
console.log(`LIVE_TOTAL|${ok ? 'PASS' : 'FAIL'}`);
process.exit(ok ? 0 : 2);
