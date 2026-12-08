# M6-PWA-001 — аудит PWA (установка на Android)

**Карта:** `M6-PWA-001` — ранний срез M6: установка с HTTPS, standalone-окно, офлайн-перезапуск, данные в IndexedDB.
**Дата:** 2026-11-24, срез состояния на 00:48 +03. **Роль:** auditor (процессный режим); фактический тип — `general`.
**Вход:** `docs/PWA.md`; карта `docs/superpowers/plans/2026-11-23-m2-plan.md:77-85`; `.runs/M2/reports/PWA-001-worker.md`; `.runs/M2/reports/PWA-001-reviewer.md` (+ `.json`); `.runs/M2/artifacts/PWA-001/browser-gate.json`; `www/manifest.webmanifest`; `www/sw.js`; `www/index.html`; `test/pwa.test.js`; `.runs/M2/before/PWA-001/index.html`; `.runs/M2/journal.jsonl`; `docs/PROBLEMS_REGISTER.md`; гейт-скрипт `C:\Temp\opencode\pwa-gate.mjs`.
**Границы:** код и чужие отчёты не правил; PWA-гейт не перезапускал (проверил свежесть, `appHash` и сам гейт-скрипт); в `docs/PROBLEMS_REGISTER.md` добавлены TD-DEV-15…17. Во время аудита (00:45:53) в рабочем дереве появились правки `docs/PWA.md:27` и `scripts/serve.js` — не автора карты; проверены отдельно.

## Секция 0 — «Сомнительное, что я проверил»

| Что показалось подозрительным | Как проверил | Что оказалось |
|---|---|---|
| `appHash` в гейте мог устареть после правок | `Get-FileHash -Algorithm SHA256 www/index.html`; сверка с артефактом; mtime файлов | `f767cf23b681251e4d47e586fdb7e1373d2e37aeb9b2cc3639819dc08e8eecfa` = appHash гейта. `index.html` 00:39:54, `sw.js`/manifest 00:39:51, тест 00:40:04 — всё старше гейта 00:41:32. **ОК** |
| Гейт мог работать на старом/чужом SW из переиспользованного профиля | Прочитал `C:\Temp\opencode\pwa-gate.mjs` | Профиль `chrome-profile-pwa` удаляется (`rm -rf`) перед запуском, `await navigator.serviceWorker.ready`, при отсутствии controller — reload, затем CDP `Network.emulateNetworkConditions offline` + reload. **Доказательство валидно** |
| В артефакте `sw-ready` и `sw-controller` — одинаковый payload; не видно, что `ready` реально ожидался | `pwa-gate.mjs:95-117`, `browser-gate.json` | `ready` ожидается, controller проверяется отдельно; но в артефакте поля не различимы и нет пути к скрипту → **TD-DEV-17** (самодостаточность доказательств) |
| Кодер: «`manifest.webmanifest:1-20`», «`display… :10-13`», «`icons :14-18`» | Чтение файла с нумерацией | Файл 18 строк; `display/orientation/background/theme` — 9-12; `icons` — 13-17. Сдвиг → **TD-DEV-17** |
| Кодер: «`Audit` (line 307)» | `Select-String 'const Audit'` | Факт 310 (+3 строки в `<head>`). Ревьюер это тоже отметил → **TD-DEV-17** |
| Кодер L3-1: «на LAN `SW и офлайн при этом работают`» | Правила secure context; `docs/PREVIEW.md` (`isSecureContext=false`); N-1 ревьюера | **Неверно**: `http://192.168.x.x` — не secure context, SW не регистрируется, офлайн-старта нет. → **TD-DEV-17** |
| Спека `docs/PWA.md:27` утверждала, что LAN-вариант «работает» | Чтение до/после; grep на 00:48 | Исправлена в 00:45:53 на «не secure context»; но «только с Pages HTTPS» игнорирует `localhost` (гейт 6/6 доказывает SW на localhost) → **TD-DEV-15** |
| Спека `docs/PWA.md:38`: «Pages деплоит `www/` при каждом пуше в `main`» | `docs/PREVIEW.md §2`, `git ls-files .github`, `.gitignore:5` | Workflow в репозиторий не входит и игнорируется; источник Pages — `gh-pages`, обновляется `git subtree push`. Инструкция вводит в заблуждение при приёмке → **TD-DEV-15** |
| `scripts/serve.js` отдаёт `.webmanifest` как `application/octet-stream` | Чтение карты типов; `HEAD http://localhost:8080/manifest.webmanifest` | До 00:45:53 — да (fallback); после правки — `200 application/manifest+json; charset=utf-8`. Правка вне карты, uncommitted; в TD не заводил (закрыта), требует коммита |
| Снапшот отката может быть не равен HEAD | `git hash-object before/PWA-001/index.html` vs `git rev-parse HEAD:www/index.html` | `8ab5b668b90b3f26eb6b7a6997c2b05e6e9a2585` = `8ab5b668…`, 84 211 байт. **ОК** |
| Заявлено «+12/−0, 2 хунка» | `git diff -U0`, `git diff --numstat` | `@@ -8,0 +9,3 @@`, `@@ -1669,0 +1673,9 @@`; `12 0`. **ОК** |
| Защищённые функции могли быть переписаны | Контекст хунков + `git diff` | Изменены только `<head>` и хвост модуля после IIFE; `Monitor`/`renderTab`/`renderNote`/`WordLearningService`/`resetToDefault`/`clearAll`/`importAll`/`planImport`/`mergeAll`/`Audit` не тронуты. **ОК** |
| `cache.addAll(ASSETS)` атомарен: 404 любого ассета валит установку SW | `fs.existsSync` по всем 22 записям | 22/22 существуют; 15 `js` = `readdirSync(www/js)`. **ОК** |
| Тесты могут быть тавтологичны | Чтение `test/pwa.test.js` | `ASSETS` сверяется с реальным `readdir`, IHDR проверяется по байтам; SW-инварианты — regex по исходнику (задекларировано L3-5, runtime закрыт гейтом). Принято, TD не заводил |
| «217/217» и «7/7» | `npm test`; `node --test test/pwa.test.js` | `# tests 217, # pass 217, # fail 0`; `# tests 7, # pass 7, # fail 0`. **ОК** |
| Inline-модуль мог не проверяться | Извлёк между маркерами (в файле ровно 1 `<script type="module">`), `node --check` | 66 585 символов, exit 0. Заявленные 66 585 — точно. **ОК** |
| Иконки могут быть пустыми/битыми/не того размера | IHDR (bytes 16/20), alpha углов, визуальный просмотр | 192×192, 512×512, 512×512, apple 180×180; colorType 6, alpha углов 255; maskable-графика внутри safe zone (bbox 133…379, r≈173.9 < 204.8). **ОК** |
| Подкаталог `/livenotepad/` сломает относительные пути | `new URL()` для `id/start_url/scope/icons`, SW cache key; live `HEAD /livenotepad/` | Всё резолвится в `/livenotepad/…`; `sw.js` в корне `www` даёт правильный scope; live 200. **ОК** |
| SW при активации удаляет кэши **всех** приложений origin | `www/sw.js:40-43`, CacheStorage per-origin | Реальный риск на общем `dropingcat.github.io` → **TD-DEV-16** |
| Reviewer TD-PWA-4: «при редкой смене CACHE накапливаются URL прошлых версий» | `www/sw.js:38-46` | Посылка неточна: при смене имени `CACHE` старый кэш удаляется. Накопление возможно только внутри одного имени при сокращении `ASSETS`, вреда нет. TD не заводил |
| `theme_color` #5a5a55 не совпадает с meta theme-color (#fafaf7/#1a1a1c) | `manifest:12`, `index.html:6-7`, цвета иконок | #5a5a55 — фон иконок, #fafaf7 — background_color; выбор брендовый, спекой не задан. Не дефект |
| MIME манифеста на GitHub Pages | `HEAD https://mdn.github.io/pwa-examples/a2hs/manifest.webmanifest` (та же платформа) | `200 application/manifest+json; charset=utf-8`; на целевом URL проверка возможна только после деплоя → `[UNVERIFIED]` |
| Live-сайт уже содержит PWA? | `HEAD https://dropingcat.github.io/livenotepad/`; grep manifest/registration; HEAD manifest/sw | Index 84 211 байт, без `rel="manifest"` и `serviceWorker`; manifest/sw → 503. PWA ещё не задеплоен — ожидаемо (README: «после следующего пуша») |
| `git subtree push` включит untracked `manifest`/`sw.js`/тест? | `git status` + семантика subtree | Нет: subtree пушит коммиты. Нужен `git add`/`commit` → деплой-предусловие |
| Журнал: время и порядок | `.runs/M2/journal.jsonl` vs mtime | Только coder-запись PWA; `logged_at 04:10` при mtime 00:41 (+3,5 ч) → рецидив **TD-DEV-9**, новый TD не заводил |
| Ревьюер не зарегистрировал свои TD | `PWA-001-reviewer.json` (`registered:false` ×5), register = 14 строк | Не зарегистрировал; аудитор завёл TD-DEV-15…17 |
| Правки вне карты (README/CHANGELOG/PREVIEW/PWA.md/serve.js) | `git status`, mtime, diff | Буккипинг Pages + фиксы N-1/N-2 (00:45:53, не кодер); PWA-формулировки «в работе» корректны; должны войти в коммит деплоя |

## 1. Вердикт

**APPROVE.**

Код и автоматические проверки карты соответствуют спеке: manifest с required-полями и тремя иконками, SW с versioned-кэшем app shell, network-first, `skipWaiting`/`clients.claim`; регистрация `./sw.js` с `updateViaCache:'none'` после `Audit`; `npm test` 217/217, `node --check` 0, inline-модуль 0, гейт 6/6 с актуальным `appHash`, `consoleErrors: []`, offline reload и `notes 5`. Скоуп ровно +12/−0 в двух хунках, защищённые функции не тронуты, снапшот отката = HEAD.

Не блокируют APPROVE, но требуют фиксации: TD-DEV-15 (неверное описание деплоя Pages в `docs/PWA.md`), TD-DEV-16 (SW удаляет чужие кэши origin), TD-DEV-17 (доказательная точность отчёта/артефакта). Внешние проверки, которые нельзя выполнить до деплоя: MIME манифеста на целевом Pages, реальная установка на Android, standalone и офлайн-перезапуск в подкаталоге `/livenotepad/`.

## 2. Проверки

| # | Команда / проверка | Факт | PASS/FAIL |
|---|---|---|---|
| 1 | `npm test` | `# tests 217`, `# pass 217`, `# fail 0` | PASS |
| 2 | `node --test test/pwa.test.js` | `# tests 7`, `# pass 7`, `# fail 0` | PASS |
| 3 | `node --check www/sw.js` | exit 0 | PASS |
| 4 | Inline-модуль по маркерам → `node --check` | 66 585 символов, exit 0 | PASS |
| 5 | Manifest: JSON и required-поля | `id/start_url/scope "./"`, `name/short_name/description/lang`, `display/standalone`, `orientation/portrait`, `background_color`, `theme_color` | PASS |
| 6 | Manifest: иконки | 192 any, 512 any, 512 maskable, `type:image/png`, относительные `src` | PASS |
| 7 | PNG IHDR и файлы | 192×192, 512×512, 512×512, apple 180×180; все файлы существуют | PASS |
| 8 | `ASSETS` | 22 записи, все существуют; 15 `./js/*.js`; нет `/`-абсолютных и внешних URL | PASS |
| 9 | SW: install/activate/fetch | `addAll(ASSETS)`+`skipWaiting`; удаление старых кэшей+`clients.claim`; GET+same-origin; navigate; network-first; `clone`; fallback `./index.html` и `request` | PASS |
| 10 | Регистрация SW | `const Audit` 310, `register('./sw.js')` 1677, top-level модуля; `catch → Audit.error('pwa',…)`; `load`/`readyState` | PASS |
| 11 | Diff | `12` вставок, `0` удалений, 2 хунка | PASS |
| 12 | Снапшот = HEAD | `8ab5b668…` = `8ab5b668…`, 84 211 байт | PASS |
| 13 | `appHash` | `f767cf23…ecfa` = `browser-gate.json` | PASS |
| 14 | Гейт | `stepCount 6`, `passCount 6`, `ok true`, offline reload, `notes 5`, `consoleErrors []` | PASS |
| 15 | Свежесть гейта | mtime файлов ≤ 00:40:04 < гейт 00:41:32 | PASS |
| 16 | Подкаталог `/livenotepad/` | `start/scope/id` и иконки резолвятся в `/livenotepad/…`; cache key `…/livenotepad/index.html` | PASS |
| 17 | MIME `manifest.webmanifest` на localhost | `200 application/manifest+json; charset=utf-8` (после правки `serve.js` 00:45:53) | PASS |
| 18 | MIME на целевом GitHub Pages | сайт ещё не задеплоен с PWA | NOT TESTED |
| 19 | Установка/standalone/офлайн на Android | телефонный тест не выполнялся | NOT TESTED |
| 20 | TD зарегистрированы | `TD-DEV-15`, `TD-DEV-16`, `TD-DEV-17` добавлены | PASS |

## 3. Соответствие DoD

| Пункт DoD | Факт |
|---|---|
| manifest: `name/short_name/start_url:"./"`, `scope:"./"`, `display:"standalone"`, цвета, иконки 192/512/maskable | Выполнено |
| SW: кэш app shell, network-first для навигации и same-origin GET, versioned cache, удаление старых, `skipWaiting`/`clients.claim` | Выполнено (широта удаления кэшей → TD-16) |
| Регистрация SW с `updateViaCache:'none'` | Выполнено |
| Offline reload открывает приложение, данные IndexedDB на месте | Гейт: `hasMonitor true`, `notes 5`, `online false` |
| `npm test` проверяет manifest и наличие иконок | 7 PWA-тестов, 217/217 |
| Гейт: SW ready, offline reload, данные, `consoleErrors` чистые, `appHash`/`stepCount`/`passCount` | 6/6, `consoleErrors []`, `appHash f767cf23…` |
| Установка с HTTPS на домашний экран Android, standalone | **Не проверено**: PWA ещё не задеплоен; телефонный тест — после `subtree push` |

## 4. Техдолги

Зарегистрированы в `docs/PROBLEMS_REGISTER.md` (строки 23-25 таблицы):

- **TD-DEV-15 (MEDIUM).** `docs/PWA.md:38` описывает деплой как автоматический при пуше в `main`; фактически Pages — ветка `gh-pages` + `git subtree push`; `docs/PWA.md:27` после правки говорит «только с Pages HTTPS», игнорируя `localhost`. Риск: ложный провал телефонной приёмки на старой сборке.
- **TD-DEV-16 (LOW).** `www/sw.js:40-43` удаляет все кэши origin, включая чужие PWA на общем `dropingcat.github.io`; нужен фильтр по префиксу.
- **TD-DEV-17 (LOW).** Смещённые номера строк в отчёте кодера (manifest, `Audit` 307 vs 310), ложное «SW/офлайн работают на LAN», артефакт гейта без хэшей `sw.js`/manifest и без пути к скрипту.

Закрыто правками 00:45:53 (не автором карты, uncommitted, требуют коммита): N-1 `docs/PWA.md:27` (LAN — не secure context), N-2 `scripts/serve.js:14` (`.webmanifest` → `application/manifest+json`; проверено live-пробой). TD на них не заводил.

Рассмотрено и **не** заведено: regex-инварианты SW в тестах (N-4 ревьюера — принято картой, runtime закрыт гейтом); накопление URL в кэше (TD-PWA-4 — посылка неточна); `theme_color` (вкусовое, совпадает с фоном иконок); отсутствие manifest-шага в гейте (DoD/спека его не требуют); отсутствие `beforeinstallprompt` (картой не требуется).

## 5. НАХОДКИ (эскап-хэтч)

| Уровень | Что нашёл | Что сделал | Где зафиксировано |
|---|---|---|---|
| 1 | — | — | — |
| 2 | Неверное описание деплоя Pages и исключение localhost в `docs/PWA.md` | техдолг TD-DEV-15 | `PROBLEMS_REGISTER.md` |
| 2 | SW удаляет кэши других приложений origin | техдолг TD-DEV-16 | `PROBLEMS_REGISTER.md` |
| 2 | Неточные номера строк/ложное LAN-утверждение в отчёте; артефакт гейта не самодостаточен | техдолг TD-DEV-17 | `PROBLEMS_REGISTER.md` |
| 3 | Деплой-предусловия: закоммитить `www/manifest.webmanifest`, `www/sw.js`, `test/pwa.test.js` и текущие правки `serve.js`/`PWA.md` (subtree пушит только коммиты), выполнить `git subtree push --prefix www origin gh-pages`, затем проверить `curl -I` manifest/sw на целевом URL, установку с иконки, standalone, офлайн-перезапуск и сохранность заметок | `[ESCALATED]` оркестратору/пользователю | этот отчёт, §1 и §6 |

## 6. Процессная оценка

- **Цепочка:** worker 00:41:11 → PWA-гейт 00:41:32 (6/6, `pwa-gate.mjs`, свежий профиль) → reviewer 00:45:18/33 (APPROVE, 4 N + 5 TD-наблюдений) → auditor 00:48. На старте аудита reviewer-артефактов ещё не было (появились в 00:45), поэтому проверял независимо; по существу расхождений нет, кроме неточной посылки reviewer TD-PWA-4.
- **Журнал:** `.runs/M2/journal.jsonl` содержит только coder-запись PWA; записи reviewer и auditor отсутствуют. `logged_at 2026-11-24T04:10:00+03:00` при mtime отчёта 00:41 — рецидив TD-DEV-9. Оркестратору: дописать reviewer/auditor-строки и не использовать `logged_at` как доказательство времени.
- **Артефакты:** worker/reviewer (md+json), `browser-gate.json`, `before/PWA-001/index.html` на месте; after-снапшот картой не требуется. Гейт-скрипт живёт только в `C:\Temp\opencode` и не указан в артефакте — TD-17.
- **Скоуп:** diff кодера ровно +12/−0; `www/js/*` и другие тесты не менялись. Правки `docs/PWA.md`, `scripts/serve.js`, `README.md`, `docs/CHANGELOG.md`, `docs/PREVIEW.md` появились вне карты (00:39 и 00:45:53) и не принадлежат отчёту кодера; по содержанию это буккипинг Pages и фиксы N-1/N-2. Все они uncommitted — деплой должен их включить.
- **Ревьюер:** не зарегистрировал свои 5 TD в реестре (`registered:false`), хотя 05 §4 требует; аудитор закрыл этот пробел TD-DEV-15…17. Ревьюерный APPROVE обоснован и совпадает с моим независимым выводом.
- **Коммитов нет.** Для закрытия карты нужен коммит новых файлов и правок, `subtree push`, затем телефонная приёмка. До неё пункт DoD «установка с HTTPS-страницы на домашний экран Android, standalone, офлайн» остаётся `[UNVERIFIED]` — это внешняя проверка, а не дефект кода.

VERDICT M6-PWA-001 (auditor): APPROVE. Отчёт: `C:\Users\Arhys\Desktop\приложение блокнот\.runs\M2\reports\PWA-001-auditor.md`. TD: TD-DEV-15, TD-DEV-16, TD-DEV-17.
