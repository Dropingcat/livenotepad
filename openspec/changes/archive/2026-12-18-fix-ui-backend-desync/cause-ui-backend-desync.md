# Cause: рассинхрон интерфейса страницы и бекенда (UI-1)

## Проблема (что видно и где)

- **Живой origin разошёлся с управляющим слоем**: страница-rендерит оболочку (title «Живой блокнот · v0.54», toast-текст, кнопки), а модуль `./js/app.js` не загружается → обработчики не вешаются, `#list` пуст (0 детей), inline classic-бут (index.html:398-406, Audit-стаб + SW-register) отработал (SW активирован .../sw.js). Консоль живой вкладки (firefox-2 dedicated, захвачен 2026-12-13, вкладка закрыта): `pageerror: SyntaxError: illegal character U+FFFD` при загрузке /js/app.js — единственный module-script на странице → именно он не парсится.
- **Байты origin** (fetch no-store, 200): index.html 51602 / app.js 275610 / sw.js 6608 — BOM `ff fe` (UTF-16LE), NUL≈половина, `content-type: charset=utf-8`; constants.js (1724) и manifest.webmanifest (650) чистые UTF-8. Дерево на диске чистое (title v0.54, APP_VERSION v0.54, package 0.5.4). Класс: деплой gh-pages не донёс фикс кодировки; артефакт app.js 275610 = байт-в-байт фикс fix-gh-pages-utf8-serve (TD-DEV-28).
- **Зонд-поправка**: `window.Audit` UNDEFINED на живом origin И на чистом localhost (0 консольных ошибок, оболочка работает) → артефакт зонда, НЕ доказательство. Доказательство = U+FFFD живого origin против чистой консоли localhost на чистых байтах.
- **Контраст localhost** (node scripts/serve.js :8080 PID 18960 + firefox-2 dedicated): 0 ошибок консоли при загрузке, заголовок v0.54, статическая оболочка на месте, `#draft` принимает текст и Enter доходит до keydown-хендлера (значение очищается); boot-рендер списка в профиле не завершился (#list 0 детей) — смоук IDB через приложение не полный (см. TD-DEV-7 открытое).

## Причины (root cause, файл:строка до фикса)

1. `buildAuditExport` (www/js/audit.js): `pending` из `m.pending`/raw pendingList.length — док дедупа, не сколько реально не дошло до БД; `lost` +`1+dropped` при сбое write (вытесненные байты остались в storage), restore `!ok` накручивал lost за ничего не менявший write (TD-DEV-11/10, audit.js:183,238-242,272-283).
2. `flushAuditQueue` (www/js/audit.js, функция flush): catch вызывал `queue.shift()` до restore — окно «сдвинули → падение → restore не дошёл» теряло сбойные события (TD-DEV-10; R-10: дубль лучше потери).
3. Monitor renderTab (www/js/app.js:1663-1666 setTab без await → 1718-1736 пишет body.innerHTML после await): два быстрых клика по вкладкам → ранний renderX разрешается позже и затирает тело чужой вкладки при актуальном `currentTab`/active-классе. Та же форма у главного render (снимок state.notes → запись после await, read-skew листа, app.js:948/1131).
4. renderLogs (www/js/app.js ~1955-1963): голые `l.text && l.text.toLowerCase()` и без гарда на branch/from/to → краш на числовых значениях из training_log (валидатор их пропускал; TD-DEV-4 UI-половина).
5. `validateImport` training_log (www/js/import.js:210-224): warning только ts/type; text/branch/from/to числовые не блокировались — write-половина TD-DEV-4.
6. Версия: `const APP_VERSION='v0.54'` в app.js + `<title>` + package.json + `DEFAULT_APP_VERSION='v0.4'` в audit.js — четыре источника; живой симптом title v0.4/APP_VERSION v0.48 из протухшей константы аудита (ML-13).
7. (Деплой, не код) gh-pages subtree удерживает UTF-16LE байты трёх файлов — фикс в дереве, деплой отдельным шагом (TD-DEV-28).

## Фикс (применено, проверка в tasks.md)

- audit.js pending = merged.length − list.length (пост-дедуп); lost: push !ok → +1 (без dropped), restore !ok не растит; flush: сбойное событие НЕ сдвигается до успешной записи (остаётся первым), останавливаем проход (дубль лучше потери; R-10).
- app.js monitorRenderSeq/activeRenderSeq: renderTab захват seq на входе, возврат перед body/footer innerHTML шести вкладок и перед insertAdjacentHTML learning; sheetRenderSeq у главного render — возврат перед list.innerHTML + навешиванием (TD-DEV-3 + read-skew). typeof-гарды renderLogs (strMatch).
- constants.js `export const APP_VERSION='v0.54'` единственный источник; app.js импортирует+реэкспортит (свой литерал удалён); audit.js DEFAULT_APP_VERSION читает APP_VERSION.
- import.js: числовые text/branch/from/to training_log → errors (не warnings).
- Тесты: test/audit.test.js (контракт pending/flush), test/audit-idb.test.js (R-1 цепь, 4, без devDep), test/import.test.js (+1 регресс), test/pwa.test.js:143 пин canonical constants.js + запрет второго литерала.

## Доказательства сохранены

- docs/PROBLEMS_REGISTER.md → TD-DEV-28 (живые байты + консоль U+FFFD + правка зонда).
- ARCHITECTURE.md §17/§12 (single-source версия + живые байты + консольное подтверждение).
- PROGRESS.md §UI-1 (полный журнал волны, коммиты, открытые TD-DEV-28/7, паттерн browse).
- megamemory: fix-ui-backend-desync (доказательства, коммиты, открытые).
- Скриншот зонда: .opencode/.tmp/live-notepad-console-evidence.png (в историю не идёт — scratch).