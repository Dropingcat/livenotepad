# RELEASE.md — выкладка и политика ключа

## Runbook (gh-pages)

1. `node scripts/sync-version.mjs .` — APP_VERSION + SW CACHE + ASSETS из package.json.
2. `git commit -am "chore(release): v0.6.0"` → ff `main` → `git push origin main`.
3. `git checkout gh-pages` → `git merge main --no-edit` → `git push origin gh-pages`.
4. Ключ хранителя: после выкладки `guardian-key.js` (публичный файл на origin) содержит runtime-ключ, если канал включён. Файл — одна строка, не JSON.
5. Проверки: `curl -s https://dropingcat.github.io/livenotepad/js/constants.js | grep APP_VERSION` → `v0.60`; живой LLM: включить канал в настройках → пузырёк получает ответ ≤2 с.

## Политика ключа (guardian-key)

- Источники ключа по приоритету: (1) runtime — переменная окружения / CI, (2) файл сайта `guardian-key.js` на том же origin, (3) локальный прокси `/guardian/` (без ключа, прокси добавляет заголовки).
- Ключ никогда не попадает в git: `guardian-key.js` — served-файл, генерируется при выкладке из env, в репозитории только шаблон/заглушка.
- CORS-правило: прокси отвечает `Access-Control-Allow-Origin: *` и `Content-Type: text/plain` — только текст, без JSON-обёртки.
- Таймаут: 2 с на запрос; при таймауте/ошибке сети — шаблонная фраза, показ не блокируется.
- Кэш: одна in-memory запись на (role, digest); не персистится.
- Только агрегаты: `computeDailyDigest` (topBranch, added, counts) + роль; текст заметок, сущности, сырое evidence не покидают устройство.

## Ротация ключа

- После каждой публичной выкладки (gh-pages deploy) ключ ротируется: старый файл `guardian-key.js` заменяется новым значением из env.
- Старый ключ инвалидируется на стороне провайдера в тот же день.
- Если ротация не выполнена — канал остаётся выключенным (opt-in не переживает выкладку без нового ключа); `resolveKey(null, GUARDIAN_KEY_B64)` возвращает null → шаблонная ветка.
- Процедура: `scripts/rotate-guardian-key.mjs` (читает env, пишет served-файл, коммитит только в gh-pages, никогда в main).