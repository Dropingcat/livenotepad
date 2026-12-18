# LiveNotepad — regression gates for refactoring

Пакет тестов по плану 1.1–4.2 (P0/P1/architecture/PWA). Не изменяет приложение, БД или package.json. Node 22. Структура qa/ выбрана специально: обычный `node --test` не должен автоматически подхватывать будущие контрактные тесты и Playwright. Проверка — по этапам, не подмена реализации.

## Установка
Распаковать содержимое каталога `livenotepad-refactor-tests` в корень репозитория (там, где `www/` и `package.json`). Не перезаписывать существующие файлы без ревью. `qa/refactor/adapter.mjs` — точка подключения к приложению. Прямые импорты согласованы с текущим `idb.js`, `sheets.js` и планом будущих модулей; новый API — предложение, а не утверждение о наличии. Если production использует другой API, адаптировать импорт или тонкую обёртку, не ослаблять assertions.

```sh
node --test qa/refactor/self/helpers.test.mjs
node scripts/refactor/run.mjs 1
node scripts/refactor/run.mjs 2
node scripts/refactor/run.mjs 3
node scripts/refactor/run.mjs 4
# только тесты новой фазы (static tripwires всё равно накопительные):
node scripts/refactor/run.mjs 2 --only
```

До реализации будущих API ожидаются RED/ошибки BLOCKED. Они не означают, что найденный баг воспроизведён. После подключения адаптера тесты должны обращаться к настоящим модулям. `node:test` timeout 15s. Тесты не должны обращаться к реальной пользовательской БД. Для IDB в Node можно использовать `npm i -D fake-indexeddb`; дополнительно проверять атомарность на настоящей IDB в браузере.

## Браузер

```sh
npm i -D @playwright/test
npx playwright install chromium
# terminal 1: запустить проектный dev server (подставить его фактический порт)
npm run dev
# terminal 2 (bash):
LN_URL=http://127.0.0.1:4173/ LN_PHASE=1 npx playwright test -c qa/refactor/e2e/playwright.config.mjs
```

PowerShell: `$env:LN_URL='http://127.0.0.1:4173/'; $env:LN_PHASE='1'; npx playwright test -c qa/refactor/e2e/playwright.config.mjs`.

Тестовый bridge `window.__LN_TEST__` включать исключительно в локальной test-сборке, не в публичной PWA. Контракт в CONTRACT.md. Для обновления нужны две реальные сборки с разными buildId; запустить `node scripts/refactor/upgrade-server.mjs /path/A/www /path/B/www`, выставить LN_URL, LN_PHASE=4, LN_RELEASE_CONTROL=http://127.0.0.1:4173/__release. LN_BROKEN_ASSET должен указывать обязательный ресурс B (по умолчанию js/app.js); при content-addressed именах изменить. Сервер хранит обе сборки, старые ресурсы доступны по уникальным хэшированным именам (>=8 hex). Иначе адаптировать раздачу к фактическому формату релиза. При P4 только offline-тест можно выбрать `-g 'offline warm boot'`. P4 upgrade без контроллера закономерно RED. Тесты используют отдельный браузерный контекст на каждый сценарий; trace и screenshots сохраняются при падении.

## Гейты

| Шаг | Автоматическая проверка | Дополнительное ревью |
|---|---|---|
| 1.1 | storage getter/operations, import rejection, cold boot | bootstrap до импортов, отсутствие побочных эффектов на import |
| 1.2 | boundaries, монотонность, 10 чтений, positive control | стратегия миграции старого evidence, фиксация времени |
| 1.3 | abort/retry, маркер и RAM, reload/edit | транзакция notes+meta; корректность escapeHtml и XSS-экранирования |
| 2.1 | reverse Promise order, CPU 6x | единственный sync commit DOM, включая callbacks |
| 2.2 | lifecycle barrier, seed transaction/concurrency, failed render | корректная обработка blocked/versionchange, существующие пустые БД |
| 2.3 | sheets sentinel, legacy null, границы, branch→main | сохранённые activeSheet и ветки различаются |
| 3.1 | state store isolation, read no writes, maintenance idem | профили до/после на одной машине и одинаковом наборе данных |
| 3.2 | 100 renders + paired user histories | источники ML events, dedup eventId, время/RNG |
| 4.1 | SW VM 404/503, cache miss, lifetime, registration, offline | cache-first допустим для immutable assets; SW VM не полноценный браузер |
| 4.2 | coverage/hash/version, broken B/live A upgrade | build-scoped resources, pinning клиентов, GC старых релизов |

Static tripwires — узкие регулярные выражения, не ESLint/AST-анализ. Не доказывают чистоту или отсутствие транзитивных зависимостей. Запуск существующего линтера и review обязательны. Формат версии в check-static допускает текущую условную нотацию v0.54 ↔ 0.5.4; согласовать её с владельцем. LOC reduction измеряется при LN_BASELINE_APP_LINES, не гейт. Performance JSON содержит 10 измерений, без произвольного SLA; baseline надо собрать до рефакторинга. CPU slowdown не является доказательством отсутствия гонок. Детерминированный unit является основным тестом.

Важные уточнения к плану: pure decay не перезаписывает baseEvidence; T и A берутся из TUNING. Timestamp 0 валиден; отрицательное время не повышает evidence. Ремонт и первый seed атомарны вместе с marker. Старый кэш нельзя удалять пока он нужен клиентам. Проверка response.ok не делает release атомарным. Manifest files — map relative path→SHA256, без хэша самого manifest (самоссылка). Файлы релиза и manifest.json должны согласовываться по версии/формату. Не включать личные данные в fixtures.

## Статус
В среде подготовки нет доступа к git clone; не запускались production unit/E2E и браузерные сценарии. Самопроверка вспомогательных инструментов выполняется отдельно, не считается проверкой LiveNotepad. Не считать фазу завершённой, пока адаптер не подключён и все её unit/static/E2E и существующие тесты не прошли. Миграция реальных накопленных evidence, DB-05 из первого аудита, lifecycle versionchange и security escaping требуют дополнительных проектных решений; они не закрываются автоматически этим пакетом.

## Статус: спеки невыполненного рефакторинга (вне `node --test`)

Эти файлы описывают план рефакторинга (адаптер `qa/refactor/adapter.mjs`, модули
`www/js/storage/safe-storage.js`, `www/js/runtime/state-store.js`), который **не реализован**:
адаптер намеренно бросает `BLOCKED`, а `*.plan.mjs` импортируют отсутствующие модули.

- Каталог вынесен из `test/`, файлы переименованы `*.test.mjs` → `*.plan.mjs`, поэтому штатный
  `node --test` их не запускает и красным не считает.
- Когда рефакторинг будет реализован — вернуть файлы в `test/`, убрать суффикс `.plan`, заменить
  `throw BLOCKED` в адаптере реальной проводкой.
- Локальный профиль браузера `.opencode/.tmp/qa-cap-recipe-profile/**` не отслеживается git
  (в индексе 0 файлов) и в репозиторий не попадает.
