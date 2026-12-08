# M6-PWA-001 — отчёт ревьюера

Карта: `M6-PWA-001` (PWA-срез: установка на Android, standalone, офлайн-перезапуск).
Спека: `docs/PWA.md`. Отчёт кодера: `.runs/M2/reports/PWA-001-worker.md`. Гейт: `.runs/M2/artifacts/PWA-001/browser-gate.json` (не перезапускался).
Дата: 2026-11-24. Роль: reviewer. Код не правился, чужие отчёты не правились.

## 1. Вердикт

**APPROVE**

DoD карты выполнен: манифест с required-полями и тремя иконками (192 any / 512 any / 512 maskable), service worker с versioned-кэшем app shell, network-first для навигации и same-origin GET, удалением старых кэшей, `skipWaiting`/`clients.claim`; в `index.html` — три `<link>` в `<head>` и регистрация `./sw.js` с `updateViaCache: 'none'` после определения `Audit`; 7 новых тестов не тавтологичны в ключевых местах (сверка `ASSETS` с `fs.readdirSync`, реальные PNG IHDR). Тесты зелёные (217/217 и 7/7), `node --check` — 0, гейт 6/6 с `appHash`, совпадающим с текущим `www/index.html`. Скоуп соблюдён: `www/index.html` изменён ровно на +12/−0 строк в двух хунках; функциональные блоки не тронуты.

Блокирующих замечаний нет. Четыре некритичных замечания (два — вне файлов карты) и четыре TD-наблюдения ниже. Два пункта проверки остаются за оркестратором/телефоном: MIME после деплоя на Pages и установка на реальном Android.

## 2. Замечания

**N-1 (minor, non-blocking).** `docs/PWA.md:27`.
- Проблема: «LAN-вариант `http://192.168.1.100:8080` тоже работает, но установка PWA и service worker надёжнее на HTTPS» вводит в заблуждение. Для `http://192.168.x.x` контекст не secure: `navigator.serviceWorker` не регистрируется, install-промпт не появляется ни при каком MIME манифеста. Там работает только веб-страница; офлайн-старт и установка — только HTTPS (Pages) или `localhost`.
- Предложение: переформулировать: «LAN — только как веб-страница для отладки; PWA-установка и SW требуют HTTPS/`localhost`». Правка документальная, вне файлов карты; решение — за оркестратором.
- Falsification: открыть `http://192.168.1.100:8080` в Chrome Android → DevTools/remote debugging → Application → Service Workers: список пуст, `'serviceWorker' in navigator` = `false`. Если SW там регистрируется — замечание снимается.

**N-2 (minor, non-blocking).** `scripts/serve.js:9-17` (карта типов), `:32` (fallback `application/octet-stream`).
- Проблема: подтверждено эмпирически — `HEAD http://localhost:8080/manifest.webmanifest` → `Content-Type: application/octet-stream`. Pages-сценарий не затронут (там тип задаёт хостинг), но локальная проверка installability на `localhost` (единственная secure-среда без деплоя) получает манифест с не-JSON MIME, что как минимум даёт warning в DevTools и может отклонить манифест.
- Предложение: одна строка `'.webmanifest': 'application/manifest+json; charset=utf-8'`. Файл вне списка карты — не менял.
- Falsification: `curl -I http://localhost:8080/manifest.webmanifest` → `application/manifest+json`. Если Chrome на localhost строит install-промпт с текущим octet-stream — приоритет замечания падает до косметики.

**N-3 (minor, non-blocking).** `www/manifest.webmanifest:12`.
- Проблема: `theme_color: "#5a5a55"` (цвет фона иконок) расходится с `<meta name="theme-color">` в `www/index.html:6-7` (`#fafaf7` light / `#1a1a1c` dark). В standalone-режиме Android строка состояния/сплэш получат тёмно-серый тон при светлом фоне листа.
- Предложение: либо осознанно оставить (бренд-цвет = фон иконок), либо выровнять с light-фоном `#fafaf7`; это вкусовое решение, картой не задано.
- Falsification: установить на Android, посмотреть цвет статус-бара и сплэша; если он воспринимается как ошибка — менять.

**N-4 (minor, non-blocking).** `test/pwa.test.js:73-113`, `:124-126`.
- Проблема: инварианты SW проверяются регулярками по исходнику (наличие строк), поэтому тест пройдёт и при «мёртвом» теле обработчика; порядок «регистрация после `Audit`» проверяется через `indexOf('const Audit')`, что ложно-положительно сработает, если строка встретится в комментарии выше. Кодер это задекларировал (L3-5), реальное поведение покрыто гейтом.
- Предложение: оставить как есть (карта требует статических инвариантов) либо позже добавить smoke-исполнение SW в node-шимe/harness. Блокером не считаю.
- Falsification: заменить тело `fetch`-обработчика на `event.respondWith(fetch(event.request))` (строки-маркеры оставить в комментарии) → тесты 4 и 6 останутся зелёными. Подтверждает хрупкость.

Замечания по номерам строк отчёта кодера — см. §4, на вердикт не влияют.

## 3. Проверки

| # | Команда / проверка | Ожидание | Факт | PASS/FAIL |
|---|---|---|---|---|
| 1 | `npm test` | `# fail 0`, 217 тестов | `# tests 217`, `# pass 217`, `# fail 0`, `# cancelled 0`, `# skipped 0`, duration 653.68 ms | PASS |
| 2 | `node --test test/pwa.test.js` | 7/7 | `# tests 7`, `# pass 7`, `# fail 0` | PASS |
| 3 | `node --check www/sw.js` | exit 0 | exit 0 | PASS |
| 4 | Manifest: required-поля | `id/start_url/scope "./"`, `name/short_name/description/lang`, `display: standalone`, `orientation: portrait`, `background_color`, `theme_color` | Все присутствуют, значения соответствуют (`manifest.webmanifest:2-12`) | PASS |
| 5 | Manifest: иконки | 192 any, 512 any, 512 maskable, `src` относительные, `type: image/png` | 3 записи, `./icons/...`, purpose `any/any/maskable`, `type: image/png` (`:14-16`) | PASS |
| 6 | PNG IHDR | 192×192, 512×512, 512×512, apple 180×180 | `icon-192 192x192`, `icon-512 512x512`, `maskable-512 512x512`, `apple-touch-icon 180x180`; все файлы — валидная PNG-сигнатура | PASS |
| 7 | Maskable safe zone | графика в пределах 40% радиуса | bbox 133..379 из 512, макс. радиус от центра 173.9 < 204.8 | PASS |
| 8 | `ASSETS` в `www/sw.js` | только относительные, 15 js, 4 иконки, index, manifest | 22 записи: `./`, `./index.html`, `./manifest.webmanifest`, 15 `./js/*.js`, 4 `./icons/*.png`; все 22 существуют на диске; абсолютных `/` и внешних URL нет | PASS |
| 9 | SW `install/activate/fetch` | addAll+skipWaiting; удаление старых + clients.claim; GET/same-origin/network-first/navigate-fallback | `sw.js:30-36`, `:38-46`, `:48-81` — всё на месте; navigation кэшируется под `./index.html`, ответ клонируется, fallback `caches.match('./index.html')` / `caches.match(request)` | PASS |
| 10 | Index `<head>` и регистрация | 3 link; `register('./sw.js', { updateViaCache:'none' })` после `Audit`; ошибка в `Audit.error`; `load`/`readyState` | `index.html:9-11`, `:1676-1681`; `Audit` определён на `:310`, регистрация на `:1677`; `catch` → `Audit.error('pwa', ...)`; ветки `readyState === 'complete'` и `load` с `{ once: true }` | PASS |
| 11 | Скоуп diff | только head + регистрация | `git diff --no-index before/PWA-001/index.html www/index.html` → 2 хунка (`@@ -8,0 +9,3 @@`, `@@ -1669,0 +1673,9 @@`), +12/−0 строк; `Monitor`/`renderNote`/`renderTab`/`WordLearningService`/`resetToDefault`/`clearAll`/`importAll`/`planImport`/`mergeAll`/`Audit` не изменены | PASS |
| 12 | Снапшот отката = HEAD | blob-хеш совпадает | `git rev-parse HEAD:www/index.html` = `git hash-object .runs/M2/before/PWA-001/index.html` = `8ab5b668…`, 84 211 байт | PASS |
| 13 | Гейт: `appHash` | SHA-256 текущего `www/index.html` = `f767cf23…` | `Get-FileHash www/index.html` = `f767cf23b681251e4d47e586fdb7e1373d2e37aeb9b2cc3639819dc08e8eecfa` — совпадает с артефактом | PASS |
| 14 | Гейт: шаги | 6/6, SW ready/controller, offline reload, notes 5, `consoleErrors: []` | `stepCount 6`, `passCount 6`, `ok true`, scope `http://localhost:8080/`, `controller true`, offline reload `hasMonitor true`, `notes 5`, `consoleErrors []` | PASS |
| 15 | Актyальность гейта | ни один файл не новее артефакта | `index.html` 00:39:54, `sw.js`/manifest 00:39:51, `pwa.test.js` 00:40:04; гейт 2026-11-23T21:41:32Z ≈ 00:41:32 локально — правки старше гейта | PASS |
| 16 | `scripts/serve.js` MIME `.webmanifest` | — | `HEAD http://localhost:8080/manifest.webmanifest` → `application/octet-stream`; тип не задан | PASS (замечание N-2) |
| 17 | MIME на Pages (`application/manifest+json`/`sw.js`) | не проверялось (нет деплоя этой версии) | — | ВНЕ ОБЪЁМА (проверка оркестратора) |
| 18 | Установка на реальном Android | телефонный тест | — | ВНЕ ОБЪЁМА (телефонный тест) |
| 19 | Браузерный гейт | не перезапускался по инструкции | — | НЕ ПОВТОРЯЛСЯ |

Дополнительно проверено без перезапуска гейта: `maskable-512.png` — отдельный файл (не копия `icon-512`), графика внутри safe zone; все `ASSETS`-пути резолвятся в существующие файлы; `/`-абсолютных и внешних URL в SW и манифесте нет.

## 4. Сверка с отчётом кодера

- «+12 добавленных строк, 0 удалённых, 2 хунка» — верно (по `--unified=0`: 12 добавлений, включая пустую строку; удалений 0).
- «22 записи в `ASSETS`», «все 15 `www/js/*.js`» — верно: 22 записи, в каталоге ровно 15 `.js`.
- «`Audit` определён на строке 307» — устарело: фактически `www/index.html:310` (после вставки 3 строк в `<head>`). Смысл (регистрация после `Audit`) верен; номера строк в отчёте указаны по состоянию до правки.
- «`index.html:9-11`» и «регистрация `1674-1681`» — совпадают с файлом.
- «PNG 192/512/512/180» — подтверждено по IHDR; «PNG-размеры и сигнатура проверяются в тесте» — верно (тест 3).
- «Гейт не запускался (зона оркестратора)» — согласуется с артефактом, который создан позже правок; расхождения между отчётом и артефактом нет.
- Рабочее дерево содержит правки вне карты: `README.md:16`, `docs/CHANGELOG.md:34` (Pages-деплой, закрытие AUD-002a-fix2, строка «M6-PWA-001 — в работе»), `docs/PREVIEW.md`. По mtime они в том же окне, что и правки карты, но по содержанию относятся к буккипингу Pages/других карт; PWA-утверждения в них корректны («в работе», не «готово»), поэтому дефектом карты не считаю. Авторство стоит подтвердить у оркестратора.

## 5. Техдолги (не регистрировались)

1. `scripts/serve.js` — добавить `'.webmanifest': 'application/manifest+json; charset=utf-8'` в карту типов (локальный install-тест на `localhost`). Приоритет низкий: Pages не затронут, LAN-установка всё равно требует secure context.
2. `docs/PWA.md:27` — переформулировать LAN-абзац (см. N-1); иначе пользователь ждёт установку, которой на LAN HTTP быть не может.
3. `test/pwa.test.js` — при желании заменить регулярки по SW на исполняемый smoke (node-шим `caches`/`self`), чтобы ловить «мёртвые» обработчики; сейчас роль runtime-проверки играет только браузерный гейт.
4. `www/sw.js:66-72` — один общий кэш без ограничения числа записей и без `cache.put` только для allow-list: при редкой смене `CACHE` в кэше накапливаются устаревшие URL прошлых версий ассетов. Практического вреда нет (удаление по смене версии), наблюдение.
5. Незакоммиченные правки `README.md`/`docs/CHANGELOG.md`/`docs/PREVIEW.md` (Pages-деплой через `gh-pages`) — вне карты; закоммитить или явно отнести к другой карте.

## 6. НАХОДКИ (09)

- **F-1 (L3, документальная).** Установка PWA и SW на LAN HTTP невозможны (insecure context), независимо от MIME манифеста. Требуется поправка `docs/PWA.md:27` и, при желании, строки README про LAN. Основной сценарий (`https://dropingcat.github.io/livenotepad/`) не затронут.
- **F-2 (L3, проверка оркестратора).** MIME `manifest.webmanifest` и `sw.js` на GitHub Pages после деплоя этой версии не проверен. Если Pages отдаст манифест не-JSON MIME, installability упадёт при работающем SW. Проверка: `curl -I https://dropingcat.github.io/livenotepad/manifest.webmanifest` → ожидается `application/manifest+json`; `.../sw.js` → `text/javascript`; затем Chrome → Application → Manifest (без ошибок) и наличие «Установить приложение».
- **F-3 (L3, инструментальная).** Локальный install-промпт нельзя подтвердить текущим `scripts/serve.js` (octet-stream), а стенд `localhost` — единственная secure-среда без деплоя. После однострочной правки MIME локальная проверка установки станет возможной.
- **F-4 (L3, граница доказательств).** Гейт шёл на `http://localhost:8080` (scope `/`), тогда как целевой деплой — подкаталог `/livenotepad/`. Относительные пути и расположение `sw.js` в корне `www/` делают scope `/livenotepad/` корректным по построению, но фактическая проверка офлайн-старта именно в подкаталоге — только после деплоя (или после локального монтирования `www` под префиксом). Риск низкий.

VERDICT M6-PWA-001: APPROVE. Отчёт: C:\Users\Arhys\Desktop\приложение блокнот\.runs\M2\reports\PWA-001-reviewer.md.
