# Proposal: fix-ui-backend-desync

## Intent

Закрыть волну «рассинхрон интерфейса страницы и бекенда» (UI-1): счётчики аудита врут после дедупа/сбоя записи и теряли сбойные события в окне shift→restore; два асинхронных рендера (монитор вкладок, главный лист) писали DOM без токена — ранний промис затирал актуальное содержимое (TD-DEV-3); renderLogs падал на нестроковых значениях training_log (TD-DEV-4 UI-половина); числовые text/branch/from/to в training_log не блокировались импортом (write-половина); версия жила в 4 местах и дрейфовала DEFAULT_APP_VERSION='v0.4' против тройки ML-13 (живой symptom: title v0.4 / APP_VERSION v0.48). Живой origin остаётся с битыми UTF-16LE байтами — деплой-шаг TD-DEV-28 (вне этого change).

## Error (наблюдаемое, с доказательствами)

1. `buildAuditExport.pending` = сырой размер очереди до дедупа → тост «(+N в очереди)» завышает; `lost` растёт за «вытесненные» байты, которые при сбое write остались в storage (TD-DEV-11, audit.js:183,238-242,272-283 старая нумерация; файл — www/js/audit.js).
2. `flushAuditQueue` сдвигал сбойное событие (shift в catch) до restore; падение между shift и restore теряло именно сбойные события (TD-DEV-10, audit.js ~flush).
3. `setTab`→`renderTab` без await; `renderTab` пишет `body.innerHTML` после await → гонка вкладок монитора (TD-DEV-3, app.js:1663-1666/1718-1736). Тот же read-skew у главного `render()` (app.js:948/1131).
4. `renderLogs`: голые `.toLowerCase()` на text/branch/from/to (app.js ~1955-1963) → UI-краш на числовых значениях из training_log (TD-DEV-4 UI-половина).
5. Импорт: числовые text/branch/from/to в training_log пропускались молча (import.js:210-224, TD-DEV-4 write-половина).
6. Версия: литерал в app.js + DEFAULT_APP_VERSION='v0.4' в audit.js + `<title>` + package.json — четыре места (ML-13), живой симптом v0.4/v0.48.
7. Живой origin `dropingcat.github.io/livenotepad/` отдаёт UTF-16LE (BOM `ff fe`, NUL≈половина, app.js 275610 байт = артефакт fix-gh-pages-utf8-serve байт-в-байт) при `charset=utf-8` для index.html/app.js/sw.js; консоль живой страницы `pageerror: SyntaxError: illegal character U+FFFD` на /js/app.js (единственный module-script → не парсится, оболочка рендерится, скрипты не управляют: #list 0 детей); localhost (node scripts/serve.js :8080 + firefox-2 dedicated) — 0 ошибок консоли, оболочка работает. Зонд `window.Audit` UNDEFINED на ОБОИХ origin — артефакт зонда, не доказательство (поправка 2026-12-13).

## Fix (что сделано, где, какие коммиты — post-hoc record)

- `www/js/audit.js`: pending пост-дедуп (merged.length − list.length); lost только при фактической потере (push !ok → +1, без dropped; restore !ok не накручивает); flush не сдвигает сбойное событие до записи (остаётся первым, дубль лучше потери). Коммит 2088566.
- `www/js/app.js`: monitorRenderSeq/activeRenderSeq (renderTab захват seq на входе, возврат перед body/footer write 6 вкладок и перед insertAdjacentHTML learning); sheetRenderSeq у главного render (возврат перед list.innerHTML + навешиванием). typeof-гарды renderLogs (strMatch). Коммит 0629ae6.
- `www/js/constants.js` + `www/js/app.js` (реэкспорт, свой литерал удалён) + `www/js/audit.js` (DEFAULT_APP_VERSION читает APP_VERSION): единственный источник версии. Коммит 0629ae6.
- `www/js/import.js:224-229`: числовые text/branch/from/to в training_log — ошибка валидации. Коммит 1311da4; регресс test/import.test.js (892a162).
- `test/audit.test.js` — ожидания под новый контракт (pending пост-дедуп; сбойный flush остаётся первым; полный сбой failed=1); `test/audit-idb.test.js` (новый, 4 теста) — R-1 цепь fallback→export дедуп→flush→training_log без devDep (fake-indexeddb отклонён: 85 пакетов, первая зависимость в нулевую серию). Коммит 3e1c74f.
- `docs/PROBLEMS_REGISTER.md` (TD-DEV-3/4/10/11 закрыты с file:line; TD-DEV-28 живые байты + консольное U+FFFD + правка зонда), `ARCHITECTURE.md` §12/§17 (single-source APP_VERSION, живые байты), `PROGRESS.md` §UI-1. Коммиты c58334d/ebf187f/a5c826c.

## Открыто (вне change, внешние шаги)

- TD-DEV-28: байтовый пин живого origin после `git subtree push --prefix www origin gh-pages` (ваш терминал/CI; ручной деплой из сессии агента запрещён правилом CI/CD). После пуша — fetch no-store пин (ff fe/NUL=0 у трёх файлов, title v0.54).
- TD-DEV-7: семантика R-1 закрыта тестом (4, без devDep); настоящий IndexedDB-прогон цепи после чистых байт origin (приложение загрузится; зонд add-note → reload persist + клик-гонка вкладок монитора для TD-DEV-3) или рабочего localhost boot (boot-рендер списка в firefox-2 dedicated не завершился — list 0 детей при 0 консольных ошибок; отложено).
- Подтверждён паттерн браузера для следующих волн: `browse firefox --dedicated` (ваши окна/приватные не трогает), relay 127.0.0.1:19988, вкладка закрывается после захвата, профиль остаётся.

## Проверки (реальный вывод, не память)

- `node --test` 673/673/0 (последний прогон после вычистки комментариев audit.js под бюджет check-diff).
- `node --check` audit.js/app.js/constants.js/import.js — exit 0.
- `node .opencode/scripts/check-diff.mjs --paths <скоуп>` — clean (0 комментариев сверх бюджета после правки).
- Пуш origin/feature/fix-gh-pages-utf8-serve ff: 2088566→a5c826c. `node scripts/serve.js` :8080 — жив (PID 18960, detached; устарел по SIGTERM harness-таймаута ранее).

## Вне скоупа (не трогал)

- TD-DEV-14 (readonly-режим транзакции импорта — статическая проверка/интеграция fake-idb), TD-DEV-18/19/21 (меню overdue/жесты), TD-DEV-25-27 (классификатор M3), GH-деплой байт (см. открыто). `test/audit.test.js` не ослаблен — ожидания перезаписаны под новый контракт; 673/0.