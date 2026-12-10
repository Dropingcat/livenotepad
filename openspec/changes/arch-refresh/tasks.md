# Tasks: arch-refresh

Задачи в порядке зависимостей. Каждая — одна атомарная единица (один коммит при применении).
agent: имя файла из `.opencode/agents/*.md` (без `build`/`plan` — это tier: `agent.tier`; например `qa-engineer.build` → файл `qa-engineer.md`, tier build). `fullstack-engineer` — fallback; специалиста `docs-engineer` в каталоге нет — записано как отсутствующая специализация.
depends_on: идентификатор задачи (не номер строки). touches: файлы, которые задача читает/правит.

1. [x] Актуализация ARCHITECTURE.md после экстракции app.js и дизайн-рефреша (фаза 1, выполнена в сессии 2026-12-10; коммит не делался — tree грязный) <!-- agent: fullstack-engineer.plan, depends_on: [], touches: [ARCHITECTURE.md] -->
2. [ ] Починить пути импортов app.js (`'./js/x.js'` → `'./x.js'`, 85 строк) и добавить `test/app.test.js`, импортирующий `www/js/app.js` напрямую (закрывает тест-половину TD-DEV-2; гардрейл «no www/js module without matching test»). Импорт-пути ломают загрузку модуля во ВСЕХ хостах (WEB-M/WEB-D/APK/EXT) — resolve относительно URL модуля даёт `www/js/js/x.js`; `node --test` этого не видит, потому что ни один тест не импортирует app.js. ВАЖНО: не трогать строку `const APP_VERSION = 'v0.51'` (рабочая копия уже несёт bump 0.5.0→0.5.1, ML-13). pwa.test.js (4 красных) — вне скоупа. <!-- agent: qa-engineer.build, depends_on: [], touches: [www/js/app.js, test/app.test.js] -->
3. [ ] Синхронизировать счётчики тестов в README.md (строка ~9 «390 тестов») и GETTING_STARTED.md (~35 «390») с фактическим `node --test` (616/612/4 в рабочей копии; 4 красных — pwa drift, не ML). Футер версии в README «Статус» при необходимости до v0.5.1. Не править pwa.test.js. <!-- agent: frontend-engineer.build, depends_on: [1], touches: [README.md, GETTING_STARTED.md] -->

## Notes
- Набор B (ml-robustness) НЕ пересоздаётся — `openspec/changes/ml-robustness/tasks.md` уже аннотирован (8 задач, все `[ ]`). Диспатч как есть, волнами по depends_on.
- Ни одна задача не меняет ML_DEFAULTS/ML_BOUNDS/ALPHA_ARMS/bandit.minEvents и не трогает pwa.test.js (вне обоих наборов).
- Тест-гейт: `node --test` на выходе каждой задачи; фактический счётчик из вывода, не из памяти. Новые тесты добавляются, существующие не удаляются и не ослабляются.
- tree грязный (uncommitted: package.json 0.5.1, index.html v0.51 + aria-label, app.js APP_VERSION, pwa.test.js 4 красных). Коммит/PR — только по явному подтверждению пользователя.