# Tasks: arch-refresh

Задачи в порядке зависимостей. Каждая — одна атомарная единица (один коммит при применении).
agent: имя файла из `.opencode/agents/*.md` (без `build`/`plan` — это tier: `agent.tier`; например `qa-engineer.build` → файл `qa-engineer.md`, tier build). `fullstack-engineer` — fallback; специалиста `docs-engineer` в каталоге нет — записано как отсутствующая специализация.
depends_on: идентификатор задачи (не номер строки). touches: файлы, которые задача читает/правит.

1. [x] Актуализация ARCHITECTURE.md после экстракции app.js и дизайн-рефреша (фаза 1, выполнена в сессии 2026-12-10; коммит не делался — tree грязный) <!-- agent: fullstack-engineer.plan, depends_on: [], touches: [ARCHITECTURE.md] -->
2. [x] Починить пути импортов app.js (`'./js/x.js'` → `'./x.js'`, фактически 37 specifiers + 2 dynamic) и добавить `test/app.test.js`, импортирующий `www/js/app.js` напрямую (закрывает тест-половину TD-DEV-2; гардрейл one-test-per-module). Импорт-пути ломали загрузку модуля во ВСЕХ хостах (resolve относительно URL модуля давал `www/js/js/x.js`); `node --test` этого не видел (ни один тест не импортировал app.js). ВАЖНОЕ РЕШЕНИЕ: строка `const APP_VERSION = 'v0.51'` не трогалась (тройная синхронизация ML-13 в chore(version)+fix(app.js), тот же PR). pwa.test.js (красный drift) — вне скоупа. Выполнено в сессии 2026-12-10, коммит 84874d1 `fix(app.js): module-relative imports...`, test/app.test.js проходит 1/1. <!-- agent: qa-engineer.build, depends_on: [], touches: [www/js/app.js, test/app.test.js] -->
3. [x] Синхронизировать счётчики тестов в README.md (строка ~9 «390 тестов») и GETTING_STARTED.md (~35 «390») с фактическим `node --test` (622 pass; 5 fail — pwa drift, не ML, в скоупе задач НЕ трогался). «Статус» v0.4.0/M8 → v0.5.1. Выполнено в сессии, коммит 91940e7 `docs(counters)...`. <!-- agent: frontend-engineer.build, depends_on: [1], touches: [README.md, GETTING_STARTED.md] -->

## Notes
- Набор B (ml-robustness) НЕ пересоздаётся — `openspec/changes/ml-robustness/tasks.md` уже аннотирован (8 задач, все `[ ]`). Диспатч как есть, волнами по depends_on.
- Ни одна задача не меняет ML_DEFAULTS/ML_BOUNDS/ALPHA_ARMS/bandit.minEvents и не трогает pwa.test.js (вне обоих наборов).
- Тест-гейт: `node --test` на выходе каждой задачи; фактический счётчик из вывода, не из памяти. Новые тесты добавляются, существующие не удаляются и не ослабляются.
- tree грязный (uncommitted: package.json 0.5.1, index.html v0.51 + aria-label, app.js APP_VERSION, pwa.test.js 4 красных). Коммит/PR — только по явному подтверждению пользователя.